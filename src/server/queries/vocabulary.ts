import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import type { VocabularyFilter } from "@/lib/vocabulary";

export const DEFAULT_PAGE_SIZE = 100;

function filterWhere(filter: VocabularyFilter, now: Date): Prisma.VocabularyWhereInput {
  switch (filter) {
    case "new":
      return { status: "NEW" };
    case "learning":
      return { status: "LEARNING" };
    case "learned":
      return { status: "LEARNED" };
    case "due":
      return { progress: { is: { nextReviewAt: { lte: now } } } };
    case "forgettable":
      return { isForgettable: true };
    default:
      return {};
  }
}

function searchWhere(query: string): Prisma.VocabularyWhereInput {
  const q = query.trim().toLowerCase();
  if (!q) return {};
  // SQLite LIKE ASCII'de büyük/küçük harf duyarsızdır; normalizedWord zaten küçük harflidir.
  return {
    OR: [{ normalizedWord: { contains: q } }, { meaning: { contains: query.trim() } }, { meaning: { contains: q } }],
  };
}

/** Vocabulary listesi: arama + filtre + sayfalama. En son kaydedilen önce. */
export async function searchVocabulary(
  db: PrismaClient,
  opts: {
    query?: string;
    filter?: VocabularyFilter;
    limit?: number;
    now?: Date;
    letter?: string | null;
    sort?: "recent" | "az";
    level?: string | null;
  },
) {
  const now = opts.now ?? new Date();
  const limit = Math.min(Math.max(1, opts.limit ?? DEFAULT_PAGE_SIZE), 2000);
  const where: Prisma.VocabularyWhereInput = {
    AND: [
      filterWhere(opts.filter ?? "all", now),
      searchWhere(opts.query ?? ""),
      opts.letter ? { normalizedWord: { startsWith: opts.letter } } : {},
      opts.level ? { cefr: opts.level } : {},
    ],
  };

  const [rows, total] = await Promise.all([
    db.vocabulary.findMany({
      where,
      orderBy: opts.sort === "az" ? [{ normalizedWord: "asc" }] : [{ createdAt: "desc" }, { id: "desc" }],
      take: limit,
      select: {
        id: true,
        word: true,
        meaning: true,
        partOfSpeech: true,
        status: true,
        cefr: true,
        seenCount: true,
        createdAt: true,
        _count: { select: { occurrences: true } },
        occurrences: {
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          take: 1,
          select: { pageNumber: true, pdfDocument: { select: { filename: true } } },
        },
      },
    }),
    db.vocabulary.count({ where }),
  ]);

  return {
    total,
    items: rows.map(({ occurrences, _count, ...rest }) => ({
      ...rest,
      occurrenceCount: _count.occurrences,
      firstSeen: occurrences[0]
        ? { pageNumber: occurrences[0].pageNumber, filename: occurrences[0].pdfDocument.filename }
        : null,
    })),
  };
}

/** Filtre sekmelerindeki sayılar. */
export async function getFilterCounts(db: PrismaClient, now = new Date()): Promise<Record<VocabularyFilter, number>> {
  const [all, groups, due, forgettable] = await Promise.all([
    db.vocabulary.count(),
    db.vocabulary.groupBy({ by: ["status"], _count: { _all: true } }),
    db.vocabulary.count({ where: filterWhere("due", now) }),
    db.vocabulary.count({ where: { isForgettable: true } }),
  ]);
  const byStatus = Object.fromEntries(groups.map((g) => [g.status, g._count._all]));
  return {
    all,
    new: byStatus.NEW ?? 0,
    learning: byStatus.LEARNING ?? 0,
    learned: byStatus.LEARNED ?? 0,
    due,
    forgettable,
  };
}

/**
 * Detay paneli: kelime + tüm karşılaşmalar (ilk görülen önce). "İlk görüldüğü sayfa" ve
 * "tekrar görüldüğü sayfalar" ayrı saklanmaz; karşılaşma sırasından türetilir.
 */
export async function getVocabularyDetail(db: PrismaClient, id: string) {
  const vocab = await db.vocabulary.findUnique({
    where: { id },
    include: {
      progress: true,
      occurrences: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: {
          id: true,
          pageNumber: true,
          contextSentence: true,
          createdAt: true,
          pdfDocument: { select: { id: true, filename: true } },
        },
      },
    },
  });
  if (!vocab) return null;

  const [first, ...rest] = vocab.occurrences;

  // Karşılaşmaları PDF'e göre grupla (ilk görülme sırasını koruyarak)
  const sources = new Map<string, { pdfId: string; filename: string; pages: number[] }>();
  for (const occ of vocab.occurrences) {
    const key = occ.pdfDocument.id;
    if (!sources.has(key)) sources.set(key, { pdfId: key, filename: occ.pdfDocument.filename, pages: [] });
    sources.get(key)!.pages.push(occ.pageNumber);
  }

  return {
    ...vocab,
    occurrenceCount: vocab.occurrences.length,
    firstSeen: first ? { pdfId: first.pdfDocument.id, filename: first.pdfDocument.filename, pageNumber: first.pageNumber } : null,
    seenAgain: rest.map((o) => ({ pdfId: o.pdfDocument.id, filename: o.pdfDocument.filename, pageNumber: o.pageNumber })),
    sources: [...sources.values()],
  };
}

export type VocabularyDetail = NonNullable<Awaited<ReturnType<typeof getVocabularyDetail>>>;

/** A–Z şeridi için: her baş harfte kaç kelime var (normalizedWord küçük harftir). */
export async function getLetterCounts(db: PrismaClient): Promise<Record<string, number>> {
  const rows = await db.vocabulary.findMany({ select: { normalizedWord: true } });
  const counts: Record<string, number> = {};
  for (const r of rows) {
    const c = r.normalizedWord.charAt(0);
    counts[c] = (counts[c] ?? 0) + 1;
  }
  return counts;
}
