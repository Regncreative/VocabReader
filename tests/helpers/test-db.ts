/**
 * Testler için izole veri klasörü: geçici bir dizine migration uygulanır, gerçek data/
 * klasörüne asla dokunulmaz. Her test dosyası kendi klasörünü kullanır.
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { PrismaClient } from "@/generated/prisma/client";

export type TestDb = { db: PrismaClient; dataDir: string; cleanup: () => Promise<void> };

export async function setupTestDb(): Promise<TestDb> {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "vocab-reader-test-"));
  process.env.VOCAB_DATA_DIR = dataDir;
  execSync("npx prisma migrate deploy", {
    env: { ...process.env, VOCAB_DATA_DIR: dataDir },
    stdio: "pipe",
  });

  // Aynı süreçte önceki test dosyasından kalmış bağlantıyı kullanma
  (globalThis as { __vocabDb?: unknown }).__vocabDb = undefined;
  const { getDb } = await import("@/server/db");
  const db = await getDb();

  return {
    db,
    dataDir,
    cleanup: async () => {
      await db.$disconnect();
      (globalThis as { __vocabDb?: unknown }).__vocabDb = undefined;
      fs.rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

export async function resetTables(db: PrismaClient) {
  await db.practiceLog.deleteMany();
  await db.reviewLog.deleteMany();
  await db.wordOccurrence.deleteMany();
  await db.learningProgress.deleteMany();
  await db.vocabulary.deleteMany();
  await db.pDFDocument.deleteMany();
}
