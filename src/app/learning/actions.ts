"use server";

import { revalidatePath } from "next/cache";
import { parseMode } from "@/lib/learning";
import type { VocabularyStatusValue } from "@/lib/vocabulary";
import { getDb } from "@/server/db";
import { LearningError, recordReview } from "@/server/services/learning-service";
import { updateVocabulary, VocabularyError } from "@/server/services/vocabulary-service";
import {
  parsePracticeGame,
  PracticeError,
  recordPracticeAnswer,
  saveGameScore,
} from "@/server/services/practice-service";
import { fillMissingMeanings } from "@/server/services/translation-service";
import { fillMissingExamples } from "@/server/services/sentence-service";

type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

/**
 * Bir kartın cevabını kaydeder. Oturum her cevapta yeniden render edilmesin diye revalidate
 * yapılmaz; diğer sayfalar dinamik olduğu için gezinmede zaten güncel veriyi alır.
 */
export async function reviewAction(input: {
  vocabularyId: string;
  mode: string;
  correct: boolean;
}): Promise<Result<{ status: VocabularyStatusValue; interval: number; nextReviewAt: string }>> {
  const mode = parseMode(input?.mode);
  if (typeof input?.vocabularyId !== "string" || !mode || typeof input.correct !== "boolean") {
    return { ok: false, error: "Geçersiz istek." };
  }
  try {
    const db = await getDb();
    const r = await recordReview(db, { vocabularyId: input.vocabularyId, mode, correct: input.correct });
    return { ok: true, status: r.status, interval: r.interval, nextReviewAt: r.nextReviewAt.toISOString() };
  } catch (error) {
    if (error instanceof LearningError) return { ok: false, error: error.message };
    console.error("[learning]", error);
    return { ok: false, error: "Cevap kaydedilemedi. Tekrar dene." };
  }
}

/** "Öğrenildi olarak işaretle": kelime artık tekrar sırasına alınmaz. */
export async function markLearnedAction(vocabularyId: string): Promise<Result<object>> {
  if (typeof vocabularyId !== "string") return { ok: false, error: "Geçersiz istek." };
  try {
    const db = await getDb();
    await updateVocabulary(db, vocabularyId, { status: "LEARNED" });
    return { ok: true };
  } catch (error) {
    if (error instanceof VocabularyError) return { ok: false, error: error.message };
    console.error("[learning]", error);
    return { ok: false, error: "Kelime işaretlenemedi." };
  }
}

/** Oyun cevabı (Kart Çevir, Quiz, Eşleştir, Forgettable). SM-2'yi etkilemez; XP kaydedilir. */
export async function practiceAnswerAction(input: {
  vocabularyId: string;
  known: boolean;
  game: string;
  points?: number;
}): Promise<Result<{ isForgettable: boolean; forgottenCount: number; points: number }>> {
  const game = parsePracticeGame(input?.game);
  if (typeof input?.vocabularyId !== "string" || typeof input.known !== "boolean" || !game) {
    return { ok: false, error: "Geçersiz istek." };
  }
  if (input.points !== undefined && typeof input.points !== "number") return { ok: false, error: "Geçersiz istek." };
  try {
    const db = await getDb();
    const r = await recordPracticeAnswer(db, {
      vocabularyId: input.vocabularyId,
      known: input.known,
      game,
      points: input.points,
    });
    return { ok: true, ...r };
  } catch (error) {
    if (error instanceof PracticeError) return { ok: false, error: error.message };
    console.error("[practice]", error);
    return { ok: false, error: "Cevap kaydedilemedi." };
  }
}

/** Tamamlanan oyun turu (Quiz / Eşleştir): en iyi skor tablosuna yazılır. */
export async function saveGameScoreAction(input: {
  game: string;
  score: number;
  correct: number;
  total: number;
  bestCombo: number;
  durationMs: number;
}): Promise<Result<{ isBest: boolean; previousBest: number | null }>> {
  const game = parsePracticeGame(input?.game);
  const nums = [input?.score, input?.correct, input?.total, input?.bestCombo, input?.durationMs];
  if (!game || nums.some((n) => typeof n !== "number")) return { ok: false, error: "Geçersiz istek." };
  try {
    const db = await getDb();
    // revalidate yok: mevcut sayfayı yenileyip sonuç ekranını sıfırlardı (Learning zaten dinamik)
    const r = await saveGameScore(db, { ...input, game });
    return { ok: true, ...r };
  } catch (error) {
    console.error("[practice]", error);
    return { ok: false, error: "Skor kaydedilemedi." };
  }
}

/** Anlamı boş kelimeleri çeviri servisiyle doldurur (en fazla 40 kelime / çağrı). */
export async function fillMissingMeaningsAction(): Promise<
  Result<{ filled: number; failed: number; remaining: number; unavailable: boolean }>
> {
  try {
    const db = await getDb();
    const r = await fillMissingMeanings(db, { limit: 40 });
    revalidatePath("/learning");
    revalidatePath("/vocabulary");
    return { ok: true, ...r };
  } catch (error) {
    console.error("[translation]", error);
    return { ok: false, error: "Anlamlar doldurulamadı." };
  }
}

/** Örnek cümlesi olmayan kelimelere İngilizce tanım ve örnek cümle getirir (en fazla 25 kelime / çağrı). */
export async function fillExamplesAction(): Promise<Result<{ filled: number; failed: number; unavailable: boolean }>> {
  try {
    const db = await getDb();
    const r = await fillMissingExamples(db, { limit: 25 });
    revalidatePath("/learning");
    return { ok: true, ...r };
  } catch (error) {
    console.error("[sentences]", error);
    return { ok: false, error: "Örnek cümleler getirilemedi." };
  }
}
