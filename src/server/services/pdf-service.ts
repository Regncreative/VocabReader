import { createHash, randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { getPdfDir } from "@/server/paths";
import { inspectPdf, PdfInspectError, type PdfInspectErrorCode } from "@/server/pdf/inspect";

/** Tek bir PDF için üst sınır. Yerel kullanım için cömert, ama sınırsız değil. */
export const MAX_PDF_BYTES = 512 * 1024 * 1024;

export type PdfImportErrorCode = PdfInspectErrorCode | "TOO_LARGE" | "DUPLICATE";

export class PdfImportError extends Error {
  constructor(
    public readonly code: PdfImportErrorCode,
    message: string,
    public readonly existingId?: string,
  ) {
    super(message);
    this.name = "PdfImportError";
  }
}

/** Kullanıcıdan gelen dosya adını gösterim için güvenli hâle getirir. */
export function sanitizeFilename(input: string | null | undefined): string {
  const base = path.basename(String(input ?? "").replace(/\\/g, "/"));
  const cleaned = base.replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim();
  const limited = cleaned.slice(0, 200);
  return limited || "Adsız.pdf";
}

/** data/pdfs içindeki göreli adı mutlak yola çevirir; klasör dışına çıkılamaz. */
export function resolveStoredPdf(filePath: string): string {
  return path.join(getPdfDir(), path.basename(filePath));
}

async function removeQuietly(file: string) {
  await fs.rm(file, { force: true }).catch(() => {});
}

/**
 * PDF'i içe aktarır:
 *  1. Akışı geçici dosyaya yazar, aynı anda SHA-256 ve boyut hesaplar (bellekte tutmaz)
 *  2. Aynı içerik zaten varsa reddeder (DUPLICATE + mevcut kaydın id'si)
 *  3. pdf.js ile doğrular ve sayfa sayısını okur
 *  4. Dosyayı kalıcı adına taşır, ardından DB kaydını oluşturur
 * Herhangi bir adımda hata olursa diskte yarım dosya bırakılmaz.
 */
export async function importPdf(
  db: PrismaClient,
  input: { source: AsyncIterable<Uint8Array>; filename: string; maxBytes?: number },
) {
  const maxBytes = input.maxBytes ?? MAX_PDF_BYTES;
  const pdfDir = getPdfDir();
  await fs.mkdir(pdfDir, { recursive: true });

  const id = randomUUID();
  const tmpPath = path.join(pdfDir, `.upload-${id}.part`);
  const finalName = `${id}.pdf`;
  const finalPath = path.join(pdfDir, finalName);

  const hash = createHash("sha256");
  let size = 0;

  try {
    const out = createWriteStream(tmpPath, { flags: "wx" });
    const closed = new Promise<void>((resolve, reject) => {
      out.on("close", resolve);
      out.on("error", reject);
    });
    try {
      for await (const chunk of input.source) {
        size += chunk.byteLength;
        if (size > maxBytes) {
          throw new PdfImportError("TOO_LARGE", `PDF en fazla ${Math.round(maxBytes / 1024 / 1024)} MB olabilir.`);
        }
        hash.update(chunk);
        if (!out.write(chunk)) await new Promise<void>((r) => out.once("drain", () => r()));
      }
    } finally {
      out.end();
      await closed;
    }

    if (size === 0) throw new PdfImportError("NOT_PDF", "Dosya boş.");

    const fileHash = hash.digest("hex");
    const existing = await db.pDFDocument.findUnique({ where: { fileHash }, select: { id: true } });
    if (existing) {
      throw new PdfImportError("DUPLICATE", "Bu PDF zaten kütüphanede.", existing.id);
    }

    const { totalPages } = await inspectPdf(tmpPath).catch((error: unknown) => {
      if (error instanceof PdfInspectError) throw new PdfImportError(error.code, error.message);
      throw error;
    });

    await fs.rename(tmpPath, finalPath);

    try {
      return await db.pDFDocument.create({
        data: {
          id,
          filename: sanitizeFilename(input.filename),
          filePath: finalName,
          fileHash,
          fileSize: size,
          totalPages,
        },
      });
    } catch (error) {
      await removeQuietly(finalPath);
      // Aynı dosya eşzamanlı yüklendiyse UNIQUE(fileHash) yakalar
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const other = await db.pDFDocument.findUnique({ where: { fileHash }, select: { id: true } });
        throw new PdfImportError("DUPLICATE", "Bu PDF zaten kütüphanede.", other?.id);
      }
      throw error;
    }
  } finally {
    await removeQuietly(tmpPath);
  }
}

/**
 * PDF'i siler. Önce DB kaydı silinir (karşılaşmalar cascade ile gider, kelimeler kalır),
 * sonra dosya. Dosya silinemezse yalnızca sahipsiz bir dosya kalır; kayıt asla eksik
 * dosyaya işaret etmez.
 */
export async function deletePdf(db: PrismaClient, id: string): Promise<boolean> {
  const pdf = await db.pDFDocument.findUnique({ where: { id }, select: { filePath: true } });
  if (!pdf) return false;
  await db.pDFDocument.delete({ where: { id } });
  await removeQuietly(resolveStoredPdf(pdf.filePath));
  return true;
}

/**
 * Okuma pozisyonunu kaydeder (sayfa 1..totalPages aralığına sıkıştırılır) ve
 * lastOpenedAt'i günceller. PDF yoksa null döner.
 */
export async function updateReadingPosition(db: PrismaClient, id: string, page: number) {
  if (!Number.isFinite(page)) return null;
  return db.$transaction(async (tx) => {
    const pdf = await tx.pDFDocument.findUnique({ where: { id }, select: { totalPages: true } });
    if (!pdf) return null;
    const lastReadPage = Math.min(Math.max(1, Math.trunc(page)), pdf.totalPages);
    return tx.pDFDocument.update({
      where: { id },
      data: { lastReadPage, lastOpenedAt: new Date() },
      select: { id: true, lastReadPage: true, lastOpenedAt: true },
    });
  });
}

export function getPdfForReading(db: PrismaClient, id: string) {
  return db.pDFDocument.findUnique({
    where: { id },
    select: { id: true, filename: true, totalPages: true, lastReadPage: true, filePath: true, fileSize: true },
  });
}
