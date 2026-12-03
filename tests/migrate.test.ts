import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { afterEach, describe, expect, it } from "vitest";
import { migrateDatabase } from "@/server/migrate";

const ALL = fs
  .readdirSync("prisma/migrations", { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

const dirs: string[] = [];
function tempDir() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "vocab-migrate-"));
  dirs.push(d);
  return d;
}
afterEach(() => {
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

describe("uygulama içi migration", () => {
  it("yeni veritabanını oluşturur, tekrar çalışınca bir şey yapmaz", () => {
    const file = path.join(tempDir(), "v.db");
    expect(migrateDatabase(file, "prisma/migrations")).toEqual({ applied: ALL, fresh: true });
    expect(migrateDatabase(file, "prisma/migrations")).toEqual({ applied: [], fresh: false });
    const db = new Database(file, { readonly: true });
    const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((t) => t.name);
    db.close();
    expect(tables).toEqual(expect.arrayContaining(["Vocabulary", "PDFDocument", "PageView", "SentenceTranslation"]));
  });

  it("Prisma CLI ile uyumlu: migrate deploy uygulanacak migration bulmaz", () => {
    const dir = tempDir();
    migrateDatabase(path.join(dir, "vocab-reader.db"), "prisma/migrations");
    const out = execSync("npx prisma migrate deploy", { env: { ...process.env, VOCAB_DATA_DIR: dir }, stdio: "pipe" }).toString();
    expect(out).toMatch(/No pending migrations/i);
  });

  it("eski sürümden yükseltmede mevcut veri ve alt kayıtlar korunur", () => {
    const dir = tempDir();
    const file = path.join(dir, "v.db");
    // Yalnızca ilk iki migration'ı içeren eski bir kurulum
    const old = path.join(dir, "old");
    for (const name of ALL.slice(0, 2)) fs.cpSync(path.join("prisma/migrations", name), path.join(old, name), { recursive: true });
    migrateDatabase(file, old);

    const db = new Database(file);
    db.prepare(`INSERT INTO "PDFDocument" (id, filename, filePath, fileHash, fileSize, totalPages, updatedAt) VALUES ('p1','a.pdf','a.pdf','h',1,3,CURRENT_TIMESTAMP)`).run();
    db.prepare(`INSERT INTO "Vocabulary" (id, word, normalizedWord, updatedAt) VALUES ('v1','Dog','dog',CURRENT_TIMESTAMP)`).run();
    db.prepare(`INSERT INTO "WordOccurrence" (id, vocabularyId, pdfDocumentId, pageNumber) VALUES ('o1','v1','p1',2)`).run();
    db.close();

    const r = migrateDatabase(file, "prisma/migrations");
    expect(r.fresh).toBe(false);
    expect(r.applied).toEqual(ALL.slice(2));
    const after = new Database(file, { readonly: true });
    expect(after.prepare(`SELECT COUNT(*) AS n FROM "WordOccurrence"`).get()).toEqual({ n: 1 });
    expect(after.prepare(`SELECT word, seenCount, origin FROM "Vocabulary"`).get()).toEqual({ word: "Dog", seenCount: 0, origin: "pdf" });
    after.close();
  });
});
