import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { getDb } from "@/server/db";
import { jsonError, parseRange } from "@/server/http";
import { getPdfForReading, resolveStoredPdf } from "@/server/services/pdf-service";

/**
 * PDF dosyasını yerel diskten akıtır. HTTP Range desteklenir; pdf.js büyük dosyalarda
 * yalnızca ihtiyaç duyduğu parçaları ister. Bir id'nin içeriği hiç değişmediği için
 * tarayıcı önbelleği kalıcı kullanılabilir.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/pdfs/[id]/file">) {
  const { id } = await ctx.params;
  const db = await getDb();
  const pdf = await getPdfForReading(db, id);
  if (!pdf) return jsonError(404, "PDF bulunamadı.");

  const absPath = resolveStoredPdf(pdf.filePath);
  let size: number;
  try {
    size = (await stat(absPath)).size;
  } catch {
    return jsonError(410, "PDF dosyası diskte bulunamadı.");
  }

  const headers = new Headers({
    "Content-Type": "application/pdf",
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=31536000, immutable",
    "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(pdf.filename)}`,
  });

  const range = parseRange(request.headers.get("range"), size);
  if (range === "invalid") {
    headers.set("Content-Range", `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }

  const start = range?.start ?? 0;
  const end = range?.end ?? size - 1;
  headers.set("Content-Length", String(end - start + 1));
  if (range) headers.set("Content-Range", `bytes ${start}-${end}/${size}`);

  const stream = createReadStream(absPath, { start, end });
  request.signal.addEventListener("abort", () => stream.destroy());

  return new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, {
    status: range ? 206 : 200,
    headers,
  });
}
