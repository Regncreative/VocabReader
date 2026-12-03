import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import {
  modeNeedsMeaning,
  NEW_WORDS_PER_DAY,
  SESSION_MAX_CARDS,
  startOfDay,
  type LearningMode,
} from "@/lib/learning";

/**
 * Günlük tekrar listesi kuralları:
 *  - "Öğrenildi" durumundaki kelimeler sıraya alınmaz.
 *  - Tekrar zamanı gelmiş kelimeler (nextReviewAt ≤ şimdi) her zaman sıradadır.
 *  - Hiç çalışılmamış (LearningProgress'i olmayan) kelimelerden günde en fazla
 *    NEW_WORDS_PER_DAY tanesi sıraya alınır; bugün başlananlar bu sınırdan düşülür.
 */

const notLearned: Prisma.VocabularyWhereInput = { status: { not: "LEARNED" } };
const dueWhere = (now: Date): Prisma.VocabularyWhereInput => ({
  ...notLearned,
  progress: { is: { nextReviewAt: { lte: now } } },
});
const newWhere: Prisma.VocabularyWhereInput = { ...notLearned, progress: { is: null } };
const hasMeaning: Prisma.VocabularyWhereInput = { meaning: { not: null } };

async function newWordsLeftToday(db: PrismaClient, now: Date) {
  const introducedToday = await db.reviewLog.count({
    where: { wasNew: true, reviewedAt: { gte: startOfDay(now) } },
  });
  return { introducedToday, left: Math.max(0, NEW_WORDS_PER_DAY - introducedToday) };
}

export async function getLearningOverview(db: PrismaClient, now = new Date()) {
  const today = startOfDay(now);
  const [due, dueWithMeaning, newAvailable, newWithMeaning, learned, total, meaningPool, todayLogs, nextUpcoming, daily] =
    await Promise.all([
      db.vocabulary.count({ where: dueWhere(now) }),
      db.vocabulary.count({ where: { AND: [dueWhere(now), hasMeaning] } }),
      db.vocabulary.count({ where: newWhere }),
      db.vocabulary.count({ where: { AND: [newWhere, hasMeaning] } }),
      db.vocabulary.count({ where: { status: "LEARNED" } }),
      db.vocabulary.count(),
      db.vocabulary.count({ where: hasMeaning }),
      db.reviewLog.groupBy({ by: ["correct"], where: { reviewedAt: { gte: today } }, _count: { _all: true } }),
      db.learningProgress.findFirst({
        where: { nextReviewAt: { gt: now }, vocabulary: notLearned },
        orderBy: { nextReviewAt: "asc" },
        select: { nextReviewAt: true },
      }),
      newWordsLeftToday(db, now),
    ]);

  const reviewedCorrect = todayLogs.find((g) => g.correct)?._count._all ?? 0;
  const reviewedWrong = todayLogs.find((g) => !g.correct)?._count._all ?? 0;

  return {
    due,
    newToday: Math.min(daily.left, newAvailable),
    newAvailable,
    introducedToday: daily.introducedToday,
    learned,
    total,
    reviewedToday: reviewedCorrect + reviewedWrong,
    correctToday: reviewedCorrect,
    nextReviewAt: nextUpcoming?.nextReviewAt ?? null,
    /** Test modlarında sıraya girebilecek kelime sayısı (anlamı girilmiş olanlar) */
    testable: { due: dueWithMeaning, newToday: Math.min(daily.left, newWithMeaning) },
    /** Çoktan seçmeli testler için anlamı girilmiş toplam kelime (seçenek havuzu) */
    meaningPool,
  };
}

/** Bugün çalışılabilecek kart sayısı (sidebar rozeti için hafif sorgu). */
export async function getStudyCountToday(db: PrismaClient, now = new Date()) {
  const [due, newAvailable, daily] = await Promise.all([
    db.vocabulary.count({ where: dueWhere(now) }),
    db.vocabulary.count({ where: newWhere }),
    newWordsLeftToday(db, now),
  ]);
  return due + Math.min(daily.left, newAvailable);
}

export type SessionCard = {
  id: string;
  word: string;
  meaning: string | null;
  definition: string | null;
  partOfSpeech: string | null;
  exampleSentence: string | null;
  isNew: boolean;
};

const cardSelect = {
  id: true,
  word: true,
  meaning: true,
  definition: true,
  partOfSpeech: true,
  exampleSentence: true,
} satisfies Prisma.VocabularySelect;

/** Oturum kuyruğu: önce zamanı gelen tekrarlar (en eski önce), sonra bugünkü yeni kelimeler. */
export async function buildSessionQueue(db: PrismaClient, mode: LearningMode, now = new Date()): Promise<SessionCard[]> {
  const meaningFilter = modeNeedsMeaning(mode) ? hasMeaning : {};
  const due = await db.vocabulary.findMany({
    where: { AND: [dueWhere(now), meaningFilter] },
    orderBy: [{ progress: { nextReviewAt: "asc" } }, { id: "asc" }],
    take: SESSION_MAX_CARDS,
    select: cardSelect,
  });

  const room = SESSION_MAX_CARDS - due.length;
  const { left } = await newWordsLeftToday(db, now);
  const fresh =
    room > 0 && left > 0
      ? await db.vocabulary.findMany({
          where: { AND: [newWhere, meaningFilter] },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          take: Math.min(room, left),
          select: cardSelect,
        })
      : [];

  return [...due.map((c) => ({ ...c, isNew: false })), ...fresh.map((c) => ({ ...c, isNew: true }))];
}

/** Çoktan seçmeli seçenek havuzu: EN→TR için Türkçe anlamlar, TR→EN için İngilizce kelimeler. */
export async function getChoicePool(db: PrismaClient, mode: LearningMode, limit = 500): Promise<string[]> {
  if (mode === "flashcard") return [];
  if (mode === "en-tr") {
    const rows = await db.vocabulary.findMany({
      where: hasMeaning,
      select: { meaning: true },
      orderBy: { updatedAt: "desc" },
      take: limit,
    });
    return rows.map((r) => r.meaning!).filter(Boolean);
  }
  const rows = await db.vocabulary.findMany({ select: { word: true }, orderBy: { createdAt: "desc" }, take: limit });
  return rows.map((r) => r.word);
}

/** "Tekrar edilmesi gerekenler" listesi (Learning sayfasında gösterilir). */
export function getDueWords(db: PrismaClient, now = new Date(), limit = 20) {
  return db.vocabulary.findMany({
    where: dueWhere(now),
    orderBy: [{ progress: { nextReviewAt: "asc" } }, { id: "asc" }],
    take: limit,
    select: { id: true, word: true, meaning: true, status: true, progress: { select: { nextReviewAt: true } } },
  });
}
