import { getDb } from "@/server/db";
import { isSameOriginRequest, jsonError } from "@/server/http";
import { updateReadingPosition } from "@/server/services/pdf-service";

/**
 * Okuma pozisyonunu kaydeder. Gövde: { page: number }.
 * Hem normal fetch (keepalive) hem de sayfa kapanırken navigator.sendBeacon ile çağrılır;
 * bu yüzden Server Action yerine route handler kullanılır.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/pdfs/[id]/position">) {
  if (!isSameOriginRequest(request)) return jsonError(403, "İzin verilmeyen istek.");
  const { id } = await ctx.params;

  let page: unknown;
  try {
    ({ page } = (await request.json()) as { page?: unknown });
  } catch {
    return jsonError(400, "Geçersiz istek gövdesi.");
  }
  if (typeof page !== "number" || !Number.isFinite(page)) return jsonError(400, "Geçersiz sayfa.");

  const db = await getDb();
  const result = await updateReadingPosition(db, id, page);
  if (!result) return jsonError(404, "PDF bulunamadı.");
  return Response.json({ lastReadPage: result.lastReadPage });
}
