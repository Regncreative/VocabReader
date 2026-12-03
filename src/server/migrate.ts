import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

/**
 * Uygulama içi migration: masaüstü sürümünde Prisma CLI yoktur; veritabanı ilk açılışta burada
 * oluşturulur ve yeni sürümlerin migration'ları uygulanır.
 *
 * Prisma'nın kendi `_prisma_migrations` tablosu aynı biçimde kullanılır (checksum = migration.sql'in
 * SHA-256'sı), böylece geliştirmede `prisma migrate` ile karışık kullanılabilir: biri uyguladıysa
 * diğeri tekrar uygulamaz.
 */

export function getMigrationsDir(): string {
  return process.env.VOCAB_MIGRATIONS_DIR
    ? path.resolve(process.env.VOCAB_MIGRATIONS_DIR)
    : path.join(process.cwd(), "prisma", "migrations");
}

const TABLE_SQL = `CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
    "id"                    TEXT PRIMARY KEY NOT NULL,
    "checksum"              TEXT NOT NULL,
    "finished_at"           DATETIME,
    "migration_name"        TEXT NOT NULL,
    "logs"                  TEXT,
    "rolled_back_at"        DATETIME,
    "started_at"            DATETIME NOT NULL DEFAULT current_timestamp,
    "applied_steps_count"   INTEGER UNSIGNED NOT NULL DEFAULT 0
)`;

export type MigrationResult = { applied: string[]; fresh: boolean };

/**
 * Bekleyen migration'ları sırayla uygular. Klasör yoksa (ör. test ortamı) hiçbir şey yapmaz.
 * `fresh`: veritabanında daha önce hiç migration yoktu (yeni kurulum).
 */
export function migrateDatabase(dbFile: string, migrationsDir = getMigrationsDir()): MigrationResult {
  if (!fs.existsSync(migrationsDir)) return { applied: [], fresh: false };
  const names = fs
    .readdirSync(migrationsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(migrationsDir, d.name, "migration.sql")))
    .map((d) => d.name)
    .sort();

  const db = new Database(dbFile);
  try {
    db.pragma("busy_timeout = 5000");
    // Tablo yeniden tanımlayan migration'lar (DROP + RENAME) cascade silme tetiklemesin diye
    // foreign key denetimi işlem DIŞINDA kapatılır (işlem içindeki PRAGMA etkisizdir).
    db.pragma("foreign_keys = OFF");
    db.exec(TABLE_SQL);
    const done = new Set(
      (db.prepare(`SELECT migration_name FROM "_prisma_migrations" WHERE rolled_back_at IS NULL AND finished_at IS NOT NULL`).all() as {
        migration_name: string;
      }[]).map((r) => r.migration_name),
    );
    const fresh = done.size === 0;
    const applied: string[] = [];
    const insert = db.prepare(
      `INSERT INTO "_prisma_migrations" (id, checksum, migration_name, started_at, finished_at, applied_steps_count)
       VALUES (?, ?, ?, ?, ?, 1)`,
    );
    for (const name of names) {
      if (done.has(name)) continue;
      const sql = fs.readFileSync(path.join(migrationsDir, name, "migration.sql"), "utf8");
      const checksum = crypto.createHash("sha256").update(sql).digest("hex");
      const started = new Date().toISOString();
      // Migration ve kaydı tek işlemde: yarım kalırsa ikisi de geri alınır
      db.transaction(() => {
        db.exec(sql);
        insert.run(crypto.randomUUID(), checksum, name, started, new Date().toISOString());
      })();
      applied.push(name);
    }
    if (applied.length > 0) {
      const broken = db.pragma("foreign_key_check") as unknown[];
      if (broken.length > 0) throw new Error(`Migration sonrası ${broken.length} bozuk ilişki bulundu.`);
    }
    return { applied, fresh };
  } finally {
    db.close();
  }
}
