import type { PrismaClient } from "@/generated/prisma/client";

/**
 * Okuma amaçlı sorgular. Next.js'e bağımlı değildir (db parametre olarak verilir),
 * bu sayede testlerden ve ileride CLI/dışa aktarma araçlarından da kullanılabilir.
 */

export async function getOverviewCounts(db: PrismaClient) {
  const [pdfs, words, learned, dueForReview] = await Promise.all([
    db.pDFDocument.count(),
    db.vocabulary.count(),
    db.vocabulary.count({ where: { status: "LEARNED" } }),
    db.learningProgress.count({ where: { nextReviewAt: { lte: new Date() } } }),
  ]);
  return { pdfs, words, learned, toLearn: words - learned, dueForReview };
}

export function getRecentWords(db: PrismaClient, limit = 8) {
  return db.vocabulary.findMany({
    where: { origin: { not: "oxford3000" } }, // yalnızca okurken kaydedilenler
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      word: true,
      meaning: true,
      partOfSpeech: true,
      status: true,
      cefr: true,
      createdAt: true,
      _count: { select: { occurrences: true } },
      occurrences: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: 1,
        select: { pageNumber: true, pdfDocument: { select: { filename: true } } },
      },
    },
  });
}

export function getLastOpenedPdf(db: PrismaClient) {
  return db.pDFDocument.findFirst({
    where: { lastOpenedAt: { not: null } },
    orderBy: { lastOpenedAt: "desc" },
    select: { id: true, filename: true, lastReadPage: true, totalPages: true, lastOpenedAt: true },
  });
}

export function listPdfs(db: PrismaClient) {
  return db.pDFDocument.findMany({
    orderBy: [{ lastOpenedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    select: {
      id: true,
      filename: true,
      totalPages: true,
      lastReadPage: true,
      lastOpenedAt: true,
      createdAt: true,
      _count: { select: { occurrences: true } },
    },
  });
}

