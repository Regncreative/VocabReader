import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { dayKey } from "@/lib/gamification";

/**
 * Görülme sayımı: okuyucuda bir sayfada birkaç saniye kalınca o sayfadaki sözlük kelimeleri
 * sayılır ve Vocabulary.seenCount artırılır. Aynı sayfa aynı gün yalnızca bir kez sayılır
 * (PageView UNIQUE(pdf, sayfa, gün)); yakınlaştırma/kaydırma sayıyı şişirmez.
 */

const MAX_PER_PAGE = 100;
const MAX_KEYS = 3000;

export async function getLexicon(db: PrismaClient): Promise<[string, number][]> {
  const rows = await db.vocabulary.findMany({ select: { normalizedWord: true, seenCount: true } });
  return rows.map((r) => [r.normalizedWord, r.seenCount]);
}

export async function recordPageView(
  db: PrismaClient,
  input: { pdfId: string; pageNumber: number; counts: Record<string, number>; now?: Date },
): Promise<{ counted: boolean; seen: Record<string, number> }> {
  const entries = Object.entries(input.counts)
    .filter(([k, v]) => typeof k === "string" && k.length <= 64 && Number.isFinite(v) && v > 0)
    .slice(0, MAX_KEYS)
    .map(([k, v]) => [k, Math.min(MAX_PER_PAGE, Math.round(v))] as const);

  try {
    await db.pageView.create({
      data: { pdfDocumentId: input.pdfId, pageNumber: input.pageNumber, day: dayKey(input.now ?? new Date()) },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { counted: false, seen: {} }; // bugün bu sayfa zaten sayıldı
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      return { counted: false, seen: {} }; // PDF silinmiş
    }
    throw error;
  }
  if (entries.length === 0) return { counted: true, seen: {} };

  await db.$transaction(
    entries.map(([key, n]) => db.vocabulary.updateMany({ where: { normalizedWord: key }, data: { seenCount: { increment: n } } })),
  );
  const rows = await db.vocabulary.findMany({
    where: { normalizedWord: { in: entries.map(([k]) => k) } },
    select: { normalizedWord: true, seenCount: true },
  });
  return { counted: true, seen: Object.fromEntries(rows.map((r) => [r.normalizedWord, r.seenCount])) };
}
