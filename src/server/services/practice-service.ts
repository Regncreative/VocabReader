import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { dayKey, computeStreak, GAMES, levelInfo, XP, type GameId } from "@/lib/gamification";
import { startOfDay } from "@/lib/learning";

/**
 * Oyunlar (SM-2'den bağımsız pratik): Kart Çevir, Hızlı Quiz, Hafıza Eşleştir, Forgettable Words.
 *
 * Forgettable kuralları:
 *  - Herhangi bir oyunda "bilemedim" → kelime Forgettable Words listesine girer (sayaç artar).
 *  - Forgettable Words oyununda "bildim" → kelime listeden çıkar.
 * Her cevap PracticeLog'a XP ile yazılır (seri, günlük hedef, seviye bunlardan hesaplanır).
 */

export type PracticeGame = GameId;
export { parseGame as parsePracticeGame } from "@/lib/gamification";

export class PracticeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PracticeError";
  }
}

const clampPoints = (game: GameId, known: boolean, points: number | undefined) => {
  if (!known) return 0;
  const fallback =
    game === "match" ? XP.matchPair : game === "builder" ? XP.builderCorrect : game === "spell" || game === "cloze" ? XP.writeCorrect : XP.flipCorrect;
  const p = Number.isFinite(points) ? Math.round(points!) : fallback;
  return Math.max(0, Math.min(XP.maxPerAnswer, p));
};

export async function recordPracticeAnswer(
  db: PrismaClient,
  input: { vocabularyId: string; known: boolean; game: GameId; points?: number; now?: Date },
): Promise<{ isForgettable: boolean; forgottenCount: number; points: number }> {
  const now = input.now ?? new Date();
  const points = clampPoints(input.game, input.known, input.points);

  let data: Prisma.VocabularyUpdateInput | null = null;
  if (!input.known) data = { isForgettable: true, forgottenCount: { increment: 1 }, lastForgottenAt: now };
  else if (input.game === "forgettable") data = { isForgettable: false };

  try {
    return await db.$transaction(async (tx) => {
      const select = { isForgettable: true, forgottenCount: true } as const;
      const row = data
        ? await tx.vocabulary.update({ where: { id: input.vocabularyId }, data, select })
        : await tx.vocabulary.findUniqueOrThrow({ where: { id: input.vocabularyId }, select });
      await tx.practiceLog.create({
        data: { vocabularyId: input.vocabularyId, game: input.game, correct: input.known, points, createdAt: now },
      });
      return { ...row, points };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      throw new PracticeError("Kelime bulunamadı; silinmiş olabilir.");
    }
    throw error;
  }
}

export type PracticeCard = {
  id: string;
  word: string;
  meaning: string | null;
  definition: string | null;
  partOfSpeech: string | null;
  exampleSentence: string | null;
  isForgettable: boolean;
  forgottenCount: number;
};

const cardSelect = {
  id: true,
  word: true,
  meaning: true,
  definition: true,
  partOfSpeech: true,
  exampleSentence: true,
  isForgettable: true,
  forgottenCount: true,
} satisfies Prisma.VocabularySelect;

/** Oyun destesi. Sıralama istemcide karıştırılır. Quiz ve Eşleştir yalnızca anlamı olanları kullanır. */
export function getPracticeDeck(db: PrismaClient, game: GameId): Promise<PracticeCard[]> {
  const where: Prisma.VocabularyWhereInput =
    game === "forgettable" ? { isForgettable: true } : game === "quiz" || game === "match" ? { meaning: { not: null } } : {};
  return db.vocabulary.findMany({
    where,
    orderBy: game === "forgettable" ? [{ lastForgottenAt: "desc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "asc" }],
    take: 5000,
    select: cardSelect,
  });
}

export async function getPracticeCounts(db: PrismaClient) {
  const [all, forgettable, withMeaning] = await Promise.all([
    db.vocabulary.count(),
    db.vocabulary.count({ where: { isForgettable: true } }),
    db.vocabulary.count({ where: { meaning: { not: null } } }),
  ]);
  return { all, forgettable, withMeaning, missingMeaning: all - withMeaning };
}

/** Tamamlanan oyun turunu kaydeder (en iyi skor ve geçmiş için). */
export async function saveGameScore(
  db: PrismaClient,
  input: { game: GameId; score: number; correct: number; total: number; bestCombo: number; durationMs: number },
) {
  const int = (v: number, max: number) => Math.max(0, Math.min(max, Math.round(Number.isFinite(v) ? v : 0)));
  const total = int(input.total, 1000);
  const record = {
    game: input.game,
    score: int(input.score, 1_000_000),
    correct: Math.min(int(input.correct, 1000), total),
    total,
    bestCombo: int(input.bestCombo, 1000),
    durationMs: int(input.durationMs, 24 * 3600 * 1000),
  };
  const previousBest = await db.gameScore.findFirst({
    where: { game: input.game },
    orderBy: { score: "desc" },
    select: { score: true },
  });
  await db.gameScore.create({ data: record });
  return { isBest: !previousBest || record.score > previousBest.score, previousBest: previousBest?.score ?? null };
}

/** Oyuncu özeti: XP, seviye, seri, bugünkü XP, oyun başına en iyi skorlar. */
export async function getPlayerStats(db: PrismaClient, now = new Date()) {
  const today = startOfDay(now);
  const since = new Date(today.getTime() - 400 * 86_400_000);
  const [practiceXp, practiceXpToday, reviewCorrect, reviewCorrectToday, practiceDays, reviewDays, best, plays] =
    await Promise.all([
      db.practiceLog.aggregate({ _sum: { points: true } }),
      db.practiceLog.aggregate({ _sum: { points: true }, where: { createdAt: { gte: today } } }),
      db.reviewLog.count({ where: { correct: true } }),
      db.reviewLog.count({ where: { correct: true, reviewedAt: { gte: today } } }),
      db.practiceLog.findMany({ where: { createdAt: { gte: since } }, select: { createdAt: true } }),
      db.reviewLog.findMany({ where: { reviewedAt: { gte: since } }, select: { reviewedAt: true } }),
      db.gameScore.groupBy({ by: ["game"], _max: { score: true } }),
      db.gameScore.groupBy({ by: ["game"], _count: { _all: true } }),
    ]);

  const xp = (practiceXp._sum.points ?? 0) + reviewCorrect * XP.reviewCorrect;
  const xpToday = (practiceXpToday._sum.points ?? 0) + reviewCorrectToday * XP.reviewCorrect;
  const activeDays = new Set<string>([
    ...practiceDays.map((p) => dayKey(p.createdAt)),
    ...reviewDays.map((r) => dayKey(r.reviewedAt)),
  ]);
  const bestScores = Object.fromEntries(GAMES.map((g) => [g, best.find((b) => b.game === g)?._max.score ?? null])) as Record<
    GameId,
    number | null
  >;
  const playCounts = Object.fromEntries(GAMES.map((g) => [g, plays.find((p) => p.game === g)?._count._all ?? 0])) as Record<
    GameId,
    number
  >;

  return { xp, xpToday, ...levelInfo(xp), ...computeStreak(activeDays, now), bestScores, playCounts };
}

export type PlayerStats = Awaited<ReturnType<typeof getPlayerStats>>;
