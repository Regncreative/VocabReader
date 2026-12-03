import { Readable } from "node:stream";
import type { ReadableStream as NodeWebReadableStream } from "node:stream/web";
import { revalidatePath } from "next/cache";
import { getDb } from "@/server/db";
import { isSameOriginRequest, jsonError } from "@/server/http";
import { importPdf, MAX_PDF_BYTES, PdfImportError } from "@/server/services/pdf-service";

/**
 * PDF yükleme. Gövde: ham dosya baytları (multipart değil; büyük dosyalar belleğe alınmadan
 * diske akıtılır). Dosya adı `x-file-name` başlığında URL-encoded gelir.
 *
 * 201 { id }                       → yüklendi
 * 409 { error, existingId }        → aynı PDF zaten var
 * 400/413/415 { error }            → geçersiz dosya
 */
export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return jsonError(403, "İzin verilmeyen istek.");
  if (!request.body) return jsonError(400, "Dosya gönderilmedi.");

  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_PDF_BYTES) {
    return jsonError(413, `PDF en fazla ${Math.round(MAX_PDF_BYTES / 1024 / 1024)} MB olabilir.`);
  }

  let filename = "Adsız.pdf";
  try {
    filename = decodeURIComponent(request.headers.get("x-file-name") ?? filename);
  } catch {
    // bozuk kodlama: varsayılan ad kullanılır
  }

  try {
    const db = await getDb();
    const source = Readable.fromWeb(request.body as unknown as NodeWebReadableStream<Uint8Array>);
    const pdf = await importPdf(db, { source, filename });
    revalidatePath("/", "layout");
    return Response.json({ id: pdf.id }, { status: 201 });
  } catch (error) {
    if (error instanceof PdfImportError) {
      const status =
        error.code === "DUPLICATE" ? 409 : error.code === "TOO_LARGE" ? 413 : error.code === "NOT_PDF" ? 415 : 400;
      return jsonError(status, error.message, error.existingId ? { existingId: error.existingId } : undefined);
    }
    console.error("[upload] PDF yüklenemedi", error);
    return jsonError(500, "PDF kaydedilemedi. Lütfen tekrar dene.");
  }
}
