import type { PrismaClient } from "@/generated/prisma/client";
import { LEARNED_INTERVAL_DAYS, MODE_TO_DB, type LearningMode } from "@/lib/learning";
import { applySm2, INITIAL_SM2_STATE, nextReviewDate, QUALITY } from "@/lib/srs/sm2";
import type { VocabularyStatusValue } from "@/lib/vocabulary";

export class LearningError extends Error {
  constructor(
    public readonly code: "NOT_FOUND",
    message: string,
  ) {
    super(message);
    this.name = "LearningError";
  }
}

export type ReviewResult = {
  status: VocabularyStatusValue;
  interval: number;
  nextReviewAt: Date;
  wasNew: boolean;
};

/**
 * Bir tekrar cevabını işler (tek transaction):
 *  1. SM-2 ile yeni aralık / kolaylık katsayısı hesaplanır (Bildim = 4, Bilemedim = 2)
 *  2. LearningProgress oluşturulur ya da güncellenir
 *  3. Öğrenme durumu güncellenir: ilk tekrardan sonra "Öğreniliyor"; aralık 21 güne ulaşınca
 *     "Öğrenildi"; öğrenilmiş bir kelime bilinemezse yeniden "Öğreniliyor"
 *  4. ReviewLog kaydı eklenir (günlük sınır ve istatistikler için)
 */
export async function recordReview(
  db: PrismaClient,
  input: { vocabularyId: string; mode: LearningMode; correct: boolean; now?: Date },
): Promise<ReviewResult> {
  const now = input.now ?? new Date();
  const quality = input.correct ? QUALITY.remembered : QUALITY.forgot;

  return db.$transaction(async (tx) => {
    const vocab = await tx.vocabulary.findUnique({
      where: { id: input.vocabularyId },
      select: { id: true, progress: true },
    });
    if (!vocab) throw new LearningError("NOT_FOUND", "Kelime bulunamadı; silinmiş olabilir.");

    const wasNew = vocab.progress === null;
    const before = vocab.progress
      ? {
          easeFactor: vocab.progress.easeFactor,
          interval: vocab.progress.interval,
          repetitions: vocab.progress.repetitions,
        }
      : INITIAL_SM2_STATE;
    const after = applySm2(before, quality);
    const nextReviewAt = nextReviewDate(now, after.interval);

    await tx.learningProgress.upsert({
      where: { vocabularyId: vocab.id },
      create: { vocabularyId: vocab.id, ...after, nextReviewAt, lastReviewedAt: now },
      update: { ...after, nextReviewAt, lastReviewedAt: now },
    });

    const status: VocabularyStatusValue = after.interval >= LEARNED_INTERVAL_DAYS ? "LEARNED" : "LEARNING";
    await tx.vocabulary.update({ where: { id: vocab.id }, data: { status } });

    await tx.reviewLog.create({
      data: {
        vocabularyId: vocab.id,
        reviewedAt: now,
        mode: MODE_TO_DB[input.mode],
        quality,
        correct: input.correct,
        wasNew,
        intervalBefore: before.interval,
        intervalAfter: after.interval,
        easeFactor: after.easeFactor,
      },
    });

    return { status, interval: after.interval, nextReviewAt, wasNew };
  });
}
