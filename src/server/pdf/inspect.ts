import { readFile } from "node:fs/promises";

export type PdfInspectErrorCode = "NOT_PDF" | "ENCRYPTED" | "UNREADABLE" | "EMPTY";

export class PdfInspectError extends Error {
  constructor(
    public readonly code: PdfInspectErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "PdfInspectError";
  }
}

/**
 * PDF'in gerçekten okunabilir olduğunu doğrular ve sayfa sayısını döndürür.
 * pdf.js (legacy build) Node'da worker olmadan çalışır.
 */
export async function inspectPdf(filePath: string): Promise<{ totalPages: number }> {
  const data = new Uint8Array(await readFile(filePath));

  // "%PDF-" imzası ilk 1024 bayt içinde olmalı
  const head = Buffer.from(data.subarray(0, 1024)).toString("latin1");
  if (!head.includes("%PDF-")) {
    throw new PdfInspectError("NOT_PDF", "Dosya bir PDF değil.");
  }

  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({
    data,
    useSystemFonts: false,
    disableFontFace: true,
    verbosity: pdfjs.VerbosityLevel.ERRORS,
  });

  let totalPages: number;
  try {
    const doc = await task.promise;
    totalPages = doc.numPages;
  } catch (error) {
    const name = (error as { name?: string } | null)?.name;
    if (name === "PasswordException") {
      throw new PdfInspectError("ENCRYPTED", "Parola korumalı PDF'ler desteklenmiyor.");
    }
    throw new PdfInspectError("UNREADABLE", "PDF okunamadı; dosya bozuk olabilir.");
  } finally {
    // pdf.js 6: belge kaynakları yükleme görevi üzerinden serbest bırakılır.
    await task.destroy().catch(() => {});
  }

  if (totalPages < 1) throw new PdfInspectError("EMPTY", "PDF hiç sayfa içermiyor.");
  return { totalPages };
}
