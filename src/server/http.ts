/**
 * Route handler'lar için küçük HTTP yardımcıları (Next.js'e bağımlı değil).
 */

export type ByteRange = { start: number; end: number }; // end dahil

/**
 * "Range: bytes=..." başlığını çözer. Tek aralık desteklenir (pdf.js tek aralık ister).
 * Başlık yoksa null, geçersiz/karşılanamazsa "invalid" döner.
 */
export function parseRange(header: string | null, size: number): ByteRange | null | "invalid" {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || size === 0) return "invalid";
  const [, a, b] = match;
  if (a === "" && b === "") return "invalid";

  let start: number;
  let end: number;
  if (a === "") {
    // son N bayt
    const suffix = Number(b);
    if (suffix === 0) return "invalid";
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(a);
    end = b === "" ? size - 1 : Math.min(Number(b), size - 1);
  }
  if (start > end || start >= size) return "invalid";
  return { start, end };
}

/**
 * Durum değiştiren isteklerin yalnızca uygulamanın kendi sayfalarından gelmesini sağlar
 * (başka bir sitenin localhost'a istek atmasına karşı basit CSRF koruması).
 */
export function isSameOriginRequest(request: Request): boolean {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") return false;

  const origin = request.headers.get("origin");
  if (!origin) return fetchSite === "same-origin" || fetchSite === "none";
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function jsonError(status: number, error: string, extra?: Record<string, unknown>) {
  return Response.json({ error, ...extra }, { status });
}
