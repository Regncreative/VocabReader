"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/server/db";
import {
  deleteVocabulary,
  lookupWord,
  saveWordOccurrence,
  updateVocabulary,
  VocabularyError,
  type SaveOutcome,
  type VocabularyUpdate,
  type WordSummary,
} from "@/server/services/vocabulary-service";
import { getTranslation, type TranslationResult } from "@/server/services/translation-service";
import { checkEnglish, isKnownWord, type EnglishCheck } from "@/server/services/english-check";

/**
 * Kelime sistemi Server Action'ları. İstemciden gelen her değer burada tip olarak doğrulanır;
 * iş kuralları ve normalizasyon servis katmanındadır.
 */

type ActionResult<T> = ({ ok: true } & T) | { ok: false; error: string };

function fail(error: unknown, fallback: string): { ok: false; error: string } {
  if (error instanceof VocabularyError) return { ok: false, error: error.message };
  console.error("[vocabulary]", error);
  return { ok: false, error: fallback };
}

const isString = (v: unknown): v is string => typeof v === "string";

/**
 * Okuyucuda seçilen kelime için tek istekte: sözlükte var mı, bu sayfada kayıtlı mı ve anlık çeviri.
 * Kelime sözlükte ve anlamı girilmişse çeviri servisine gidilmez.
 */
export async function inspectSelectionAction(input: {
  word: string;
  pdfId?: string;
  pageNumber?: number;
}): Promise<
  ActionResult<{
    vocabulary: WordSummary | null;
    recordedOnThisPage: boolean;
    translation: TranslationResult | null;
    english: EnglishCheck;
  }>
> {
  if (!isString(input?.word)) return { ok: false, error: "Geçersiz istek." };
  try {
    const db = await getDb();
    const result = await lookupWord(db, {
      word: input.word,
      pdfId: isString(input.pdfId) ? input.pdfId : undefined,
      pageNumber: Number.isInteger(input.pageNumber) ? input.pageNumber : undefined,
    });
    const translation = result.vocabulary?.meaning ? null : await getTranslation(db, input.word);
    const english = result.vocabulary ? "english" : await checkEnglish(db, input.word, { translation });
    return { ok: true, ...result, translation, english };
  } catch (error) {
    return fail(error, "Kelime bilgisi alınamadı.");
  }
}

export async function saveWordAction(input: {
  word: string;
  pdfId: string;
  pageNumber: number;
  sentence: string | null;
  meaning?: string | null;
  partOfSpeech?: string | null;
}): Promise<ActionResult<{ outcome: SaveOutcome; vocabulary: WordSummary }>> {
  if (!isString(input?.word) || !isString(input.pdfId) || typeof input.pageNumber !== "number") {
    return { ok: false, error: "Geçersiz istek." };
  }
  try {
    const db = await getDb();
    // Sözlükte olmayan kelime yalnızca İngilizceyse eklenir (doğrulanamıyorsa izin verilir)
    if (!(await isKnownWord(db, input.word))) {
      const translation = await getTranslation(db, input.word);
      if ((await checkEnglish(db, input.word, { translation })) === "not_english") {
        return { ok: false, error: `“${input.word.trim()}” İngilizce bir kelime olarak bulunamadı; sözlüğe eklenmedi.` };
      }
    }
    const result = await saveWordOccurrence(db, {
      word: input.word,
      pdfId: input.pdfId,
      pageNumber: input.pageNumber,
      sentence: isString(input.sentence) ? input.sentence : null,
      meaning: isString(input.meaning) ? input.meaning : null,
      partOfSpeech: isString(input.partOfSpeech) ? input.partOfSpeech : null,
    });
    revalidatePath("/", "layout");
    return { ok: true, ...result };
  } catch (error) {
    return fail(error, "Kelime kaydedilemedi. Lütfen tekrar dene.");
  }
}

export async function updateVocabularyAction(
  id: string,
  input: VocabularyUpdate,
): Promise<ActionResult<{ vocabulary: WordSummary }>> {
  if (!isString(id) || typeof input !== "object" || input === null) return { ok: false, error: "Geçersiz istek." };
  try {
    const db = await getDb();
    const vocabulary = await updateVocabulary(db, id, {
      meaning: input.meaning,
      definition: input.definition,
      partOfSpeech: input.partOfSpeech,
      exampleSentence: input.exampleSentence,
      status: input.status,
    });
    revalidatePath("/", "layout");
    return { ok: true, vocabulary };
  } catch (error) {
    return fail(error, "Değişiklikler kaydedilemedi.");
  }
}

export async function deleteVocabularyAction(id: string): Promise<ActionResult<object>> {
  if (!isString(id)) return { ok: false, error: "Geçersiz istek." };
  try {
    const db = await getDb();
    const deleted = await deleteVocabulary(db, id);
    revalidatePath("/", "layout");
    return deleted ? { ok: true } : { ok: false, error: "Kelime bulunamadı; zaten silinmiş olabilir." };
  } catch (error) {
    return fail(error, "Kelime silinemedi.");
  }
}
