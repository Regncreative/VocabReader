import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import {
  deletePdf,
  importPdf,
  PdfImportError,
  sanitizeFilename,
  updateReadingPosition,
} from "@/server/services/pdf-service";
import { makePdf } from "./helpers/make-pdf";
import { resetTables, setupTestDb, type TestDb } from "./helpers/test-db";

let t: TestDb;
let db: PrismaClient;
const pdfDir = () => path.join(t.dataDir, "pdfs");

beforeAll(async () => {
  t = await setupTestDb();
  db = t.db;
}, 120_000);
afterAll(() => t?.cleanup());
beforeEach(async () => {
  await resetTables(db);
  fs.rmSync(pdfDir(), { recursive: true, force: true });
});

/** Buffer'ı küçük parçalar hâlinde akıtır (gerçek upload akışına benzer). */
async function* chunks(buf: Buffer, size = 64) {
  for (let i = 0; i < buf.length; i += size) yield new Uint8Array(buf.subarray(i, i + size));
}

const samplePdf = (label = "x") => makePdf([[`Page one ${label}`], ["Page two"], ["Page three"]]);
const filesInStore = () => (fs.existsSync(pdfDir()) ? fs.readdirSync(pdfDir()) : []);

describe("importPdf", () => {
  it("PDF'i kaydeder, dosyayı saklar ve sayfa sayısını okur", async () => {
    const buf = samplePdf();
    const pdf = await importPdf(db, { source: chunks(buf), filename: "Book.pdf" });

    expect(pdf.filename).toBe("Book.pdf");
    expect(pdf.totalPages).toBe(3);
    expect(pdf.fileSize).toBe(buf.length);
    expect(pdf.lastReadPage).toBe(1);
    expect(filesInStore()).toEqual([pdf.filePath]);
    expect(fs.readFileSync(path.join(pdfDir(), pdf.filePath)).equals(buf)).toBe(true);
  });

  it("aynı içerik ikinci kez yüklenemez (farklı ad olsa bile)", async () => {
    const buf = samplePdf();
    const first = await importPdf(db, { source: chunks(buf), filename: "a.pdf" });
    const err = await importPdf(db, { source: chunks(buf), filename: "kopya.pdf" }).catch((e) => e);

    expect(err).toBeInstanceOf(PdfImportError);
    expect(err.code).toBe("DUPLICATE");
    expect(err.existingId).toBe(first.id);
    expect(await db.pDFDocument.count()).toBe(1);
    expect(filesInStore()).toHaveLength(1);
  });

  it("eşzamanlı aynı yüklemede yalnızca bir kayıt oluşur", async () => {
    const buf = samplePdf("race");
    const results = await Promise.allSettled([
      importPdf(db, { source: chunks(buf), filename: "a.pdf" }),
      importPdf(db, { source: chunks(buf), filename: "b.pdf" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await db.pDFDocument.count()).toBe(1);
    expect(filesInStore()).toHaveLength(1);
  });

  it("PDF olmayan dosyayı reddeder ve iz bırakmaz", async () => {
    const err = await importPdf(db, { source: chunks(Buffer.from("merhaba")), filename: "x.pdf" }).catch((e) => e);
    expect(err.code).toBe("NOT_PDF");
    expect(await db.pDFDocument.count()).toBe(0);
    expect(filesInStore()).toHaveLength(0);
  });

  it("boyut sınırını aşan dosyayı reddeder ve iz bırakmaz", async () => {
    const err = await importPdf(db, { source: chunks(samplePdf()), filename: "x.pdf", maxBytes: 100 }).catch((e) => e);
    expect(err.code).toBe("TOO_LARGE");
    expect(filesInStore()).toHaveLength(0);
  });
});

describe("sanitizeFilename", () => {
  it("yol ve kontrol karakterlerini temizler", () => {
    expect(sanitizeFilename("../../etc/passwd.pdf")).toBe("passwd.pdf");
    expect(sanitizeFilename("C:\\Users\\me\\Kitap.pdf")).toBe("Kitap.pdf");
    expect(sanitizeFilename("a\u0000b.pdf")).toBe("ab.pdf");
    expect(sanitizeFilename("")).toBe("Adsız.pdf");
  });
});

describe("updateReadingPosition", () => {
  it("sayfayı kaydeder ve geçerli aralığa sıkıştırır", async () => {
    const pdf = await importPdf(db, { source: chunks(samplePdf()), filename: "a.pdf" });

    expect((await updateReadingPosition(db, pdf.id, 2))?.lastReadPage).toBe(2);
    expect((await updateReadingPosition(db, pdf.id, 99))?.lastReadPage).toBe(3);
    expect((await updateReadingPosition(db, pdf.id, -5))?.lastReadPage).toBe(1);

    const stored = await db.pDFDocument.findUniqueOrThrow({ where: { id: pdf.id } });
    expect(stored.lastOpenedAt).not.toBeNull();
  });

  it("olmayan PDF için null döner", async () => {
    expect(await updateReadingPosition(db, "missing", 1)).toBeNull();
  });
});

describe("deletePdf", () => {
  it("kaydı ve dosyayı siler; kelimeler korunur, o PDF'teki karşılaşmalar silinir", async () => {
    const pdf = await importPdf(db, { source: chunks(samplePdf()), filename: "a.pdf" });
    await db.vocabulary.create({
      data: {
        word: "Although",
        normalizedWord: "although",
        occurrences: { create: { pdfDocumentId: pdf.id, pageNumber: 2 } },
      },
    });

    expect(await deletePdf(db, pdf.id)).toBe(true);
    expect(await db.pDFDocument.count()).toBe(0);
    expect(await db.wordOccurrence.count()).toBe(0);
    expect(await db.vocabulary.count()).toBe(1);
    expect(filesInStore()).toHaveLength(0);
  });

  it("olmayan PDF için false döner", async () => {
    expect(await deletePdf(db, "missing")).toBe(false);
  });
});
