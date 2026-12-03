import fs from "node:fs";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "@/generated/prisma/client";
import { migrateDatabase } from "./migrate";
import { getDatabaseFile, getDataDir } from "./paths";

/**
 * Tek bir PrismaClient örneği (dev modunda hot-reload sırasında çoğalmasın diye globalde tutulur).
 *
 * better-sqlite3 adapter'ı tek bir bağlantı kullanır; bu yüzden bağlantı açılırken çalıştırılan
 * PRAGMA'lar tüm sorgular için geçerlidir. Kullanım:  const db = await getDb();
 */
type Db = PrismaClient;

const globalForDb = globalThis as unknown as { __vocabDb?: Promise<Db> };

async function createDb(): Promise<Db> {
  fs.mkdirSync(getDataDir(), { recursive: true });

  // Masaüstü sürümünde Prisma CLI yok: veritabanı burada oluşturulur / güncellenir
  const migration = migrateDatabase(getDatabaseFile());

  const adapter = new PrismaBetterSqlite3({ url: getDatabaseFile() });
  const client = new PrismaClient({ adapter });

  // İlişkisel bütünlük (ON DELETE CASCADE vb.) için foreign key kontrolü açık olmalı.
  await client.$executeRawUnsafe("PRAGMA foreign_keys = ON");
  // WAL: okuma/yazma eşzamanlılığı ve çökme sonrası veri güvenliği için.
  await client.$queryRawUnsafe("PRAGMA journal_mode = WAL");
  await client.$executeRawUnsafe("PRAGMA busy_timeout = 5000");

  // Yeni kurulum: Oxford 3000 varsayılan sözlük olarak yüklenir (VOCAB_SEED_OXFORD=0 kapatır)
  if (migration.fresh && process.env.VOCAB_SEED_OXFORD !== "0") {
    const { importWordList } = await import("./services/wordlist-service");
    await importWordList(client);
  }

  return client;
}

export function getDb(): Promise<Db> {
  if (!globalForDb.__vocabDb) {
    globalForDb.__vocabDb = createDb().catch((error) => {
      // Başarısız bağlantı denemesi önbellekte kalmasın; bir sonraki istekte tekrar denensin.
      globalForDb.__vocabDb = undefined;
      throw error;
    });
  }
  return globalForDb.__vocabDb;
}
