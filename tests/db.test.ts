/**
 * Veritabanı bütünlük testleri: duplicate engelleme ve ilişkilerin DB seviyesinde
 * garanti edildiğini doğrular. Her çalıştırmada geçici bir veri klasörüne migration uygulanır;
 * gerçek data/ klasörüne dokunulmaz.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { resetTables, setupTestDb, type TestDb } from "./helpers/test-db";

let t: TestDb;
let db: PrismaClient;

beforeAll(async () => {
  t = await setupTestDb();
  db = t.db;
}, 120_000);

afterAll(() => t?.cleanup());

beforeEach(() => resetTables(db));

let pdfCounter = 0;
function makePdf(name = "a.pdf") {
  pdfCounter += 1;
  return db.pDFDocument.create({
    data: {
      filename: name,
      filePath: `${pdfCounter}-${name}`,
      fileHash: `hash-${pdfCounter}`,
      fileSize: 100,
      totalPages: 20,
    },
  });
}

describe("PRAGMA ayarları", () => {
  it("foreign key kontrolü açık", async () => {
    const rows = await db.$queryRawUnsafe<{ foreign_keys: bigint }[]>("PRAGMA foreign_keys");
    expect(Number(rows[0].foreign_keys)).toBe(1);
  });

  it("WAL journal modu aktif", async () => {
    const rows = await db.$queryRawUnsafe<{ journal_mode: string }[]>("PRAGMA journal_mode");
    expect(rows[0].journal_mode).toBe("wal");
  });
});

describe("Vocabulary UNIQUE(normalizedWord)", () => {
  it("aynı normalize kelime ikinci kez eklenemez", async () => {
    await db.vocabulary.create({ data: { word: "Although", normalizedWord: "although" } });
    await expect(
      db.vocabulary.create({ data: { word: "ALTHOUGH", normalizedWord: "although" } }),
    ).rejects.toMatchObject({ code: "P2002" });
    expect(await db.vocabulary.count()).toBe(1);
  });

  it("farklı kelimeler (work/working) ayrı kayıt olur", async () => {
    await db.vocabulary.create({ data: { word: "work", normalizedWord: "work" } });
    await db.vocabulary.create({ data: { word: "working", normalizedWord: "working" } });
    expect(await db.vocabulary.count()).toBe(2);
  });
});

describe("WordOccurrence UNIQUE(kelime, pdf, sayfa)", () => {
  it("aynı kelime aynı PDF'in aynı sayfasında bir kez kaydedilir", async () => {
    const pdf = await makePdf();
    const v = await db.vocabulary.create({ data: { word: "Although", normalizedWord: "although" } });
    await db.wordOccurrence.create({ data: { vocabularyId: v.id, pdfDocumentId: pdf.id, pageNumber: 3 } });
    await expect(
      db.wordOccurrence.create({ data: { vocabularyId: v.id, pdfDocumentId: pdf.id, pageNumber: 3 } }),
    ).rejects.toMatchObject({ code: "P2002" });
  });

  it("farklı sayfa veya farklı PDF yeni karşılaşma olarak eklenir", async () => {
    const a = await makePdf("a.pdf");
    const b = await makePdf("b.pdf");
    const v = await db.vocabulary.create({ data: { word: "Although", normalizedWord: "although" } });
    await db.wordOccurrence.createMany({
      data: [
        { vocabularyId: v.id, pdfDocumentId: a.id, pageNumber: 3 },
        { vocabularyId: v.id, pdfDocumentId: a.id, pageNumber: 18 },
        { vocabularyId: v.id, pdfDocumentId: b.id, pageNumber: 3 },
      ],
    });
    expect(await db.wordOccurrence.count({ where: { vocabularyId: v.id } })).toBe(3);
  });
});

describe("İlişkiler", () => {
  it("var olmayan kelimeye karşılaşma eklenemez", async () => {
    const pdf = await makePdf();
    await expect(
      db.wordOccurrence.create({ data: { vocabularyId: "missing", pdfDocumentId: pdf.id, pageNumber: 1 } }),
    ).rejects.toThrow();
  });

  it("kelime silinince karşılaşmaları ve öğrenme durumu da silinir", async () => {
    const pdf = await makePdf();
    const v = await db.vocabulary.create({
      data: {
        word: "Although",
        normalizedWord: "although",
        progress: { create: {} },
        occurrences: { create: { pdfDocumentId: pdf.id, pageNumber: 3 } },
      },
    });
    await db.vocabulary.delete({ where: { id: v.id } });
    expect(await db.wordOccurrence.count()).toBe(0);
    expect(await db.learningProgress.count()).toBe(0);
  });

  it("PDF silinince kelime korunur, yalnızca o PDF'teki karşılaşmalar silinir", async () => {
    const a = await makePdf("a.pdf");
    const b = await makePdf("b.pdf");
    const v = await db.vocabulary.create({
      data: {
        word: "Although",
        normalizedWord: "although",
        occurrences: {
          create: [
            { pdfDocumentId: a.id, pageNumber: 3 },
            { pdfDocumentId: b.id, pageNumber: 5 },
          ],
        },
      },
    });
    await db.pDFDocument.delete({ where: { id: a.id } });
    expect(await db.vocabulary.count()).toBe(1);
    const left = await db.wordOccurrence.findMany({ where: { vocabularyId: v.id } });
    expect(left).toHaveLength(1);
    expect(left[0].pdfDocumentId).toBe(b.id);
  });
});
