import type { PrismaClient } from "@/generated/prisma/client";
import { startOfDay } from "@/lib/learning";

const DAY_MS = 86_400_000;
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export type DayActivity = {
  date: Date;
  reviews: number;
  correct: number;
  added: number;
  /** Oyun cevapları (PracticeLog) */
  games: number;
};

/** Son 7 günün (bugün dahil) tekrar ve yeni kelime sayıları, yerel güne göre. */
export async function getWeeklyActivity(db: PrismaClient, now = new Date()): Promise<DayActivity[]> {
  const from = new Date(startOfDay(now).getTime() - 6 * DAY_MS);
  const [reviews, added, games] = await Promise.all([
    db.reviewLog.findMany({ where: { reviewedAt: { gte: from } }, select: { reviewedAt: true, correct: true } }),
    db.vocabulary.findMany({ where: { createdAt: { gte: from }, origin: { not: "oxford3000" } }, select: { createdAt: true } }),
    db.practiceLog.findMany({ where: { createdAt: { gte: from } }, select: { createdAt: true } }),
  ]);

  const days: DayActivity[] = Array.from({ length: 7 }, (_, i) => ({
    date: new Date(from.getTime() + i * DAY_MS),
    reviews: 0,
    correct: 0,
    added: 0,
    games: 0,
  }));
  const index = new Map(days.map((d, i) => [dayKey(d.date), i]));
  for (const r of reviews) {
    const i = index.get(dayKey(r.reviewedAt));
    if (i === undefined) continue;
    days[i].reviews += 1;
    if (r.correct) days[i].correct += 1;
  }
  for (const v of added) {
    const i = index.get(dayKey(v.createdAt));
    if (i !== undefined) days[i].added += 1;
  }
  for (const g of games) {
    const i = index.get(dayKey(g.createdAt));
    if (i !== undefined) days[i].games += 1;
  }
  return days;
}

/** Kelime hazinesinin durum dağılımı ve kaynak sayıları. */
export async function getLibrarySummary(db: PrismaClient) {
  const [groups, pdfs, occurrences] = await Promise.all([
    db.vocabulary.groupBy({ by: ["status"], _count: { _all: true } }),
    db.pDFDocument.count(),
    db.wordOccurrence.count(),
  ]);
  const by = Object.fromEntries(groups.map((g) => [g.status, g._count._all])) as Record<string, number>;
  const counts = { NEW: by.NEW ?? 0, LEARNING: by.LEARNING ?? 0, LEARNED: by.LEARNED ?? 0 };
  return { ...counts, total: counts.NEW + counts.LEARNING + counts.LEARNED, pdfs, occurrences };
}

/**
 * Günün kelimesi: gün anahtarından türetilen sabit bir seçim (aynı gün hep aynı kelime).
 * Anlamı olan kelimeler öncelikli; hiç yoksa herhangi bir kelime.
 */
export async function getWordOfTheDay(db: PrismaClient, now = new Date()) {
  const key = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  const select = { id: true, word: true, meaning: true, partOfSpeech: true, exampleSentence: true } as const;
  for (const where of [{ meaning: { not: null } }, {}]) {
    const count = await db.vocabulary.count({ where });
    if (count === 0) continue;
    return db.vocabulary.findFirst({ where, orderBy: { id: "asc" }, skip: (h >>> 0) % count, select });
  }
  return null;
}
