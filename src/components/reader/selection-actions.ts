"use client";

import { inspectSelectionAction, saveWordAction } from "@/app/vocabulary/actions";
import { flyToVocabulary } from "@/lib/fly-to";
import { sfx } from "@/lib/sfx";
import { useUiStore } from "@/stores/ui-store";
import { useLexicon } from "@/stores/lexicon-store";
import { useReaderSelection, type ReaderSelection, type SaveOutcomeValue } from "@/stores/reader-store";

/**
 * Okuyucudaki seçim için sunucu işlemleri. Sonuçlar yalnızca seçim hâlâ aynıysa uygulanır
 * (kullanıcı bu arada başka bir kelime seçtiyse eski yanıt yeni seçimin üzerine yazılmaz).
 */

const store = useReaderSelection;
const isCurrent = (sel: ReaderSelection) => store.getState().selection === sel;

/** Seçimi kaydeder ve sözlük durumu + anlık çeviriyi tek istekte getirir. */
export async function selectAndLookup(sel: ReaderSelection) {
  store.getState().setSelection(sel);
  const res = await inspectSelectionAction({ word: sel.word, pdfId: sel.pdfId, pageNumber: sel.pageNumber }).catch(
    () => ({ ok: false as const, error: "Sunucuya ulaşılamadı." }),
  );
  if (!isCurrent(sel)) return;
  store
    .getState()
    .setLookup(
      res.ok
        ? {
            status: "ready",
            vocabulary: res.vocabulary,
            recordedOnThisPage: res.recordedOnThisPage,
            translation: res.translation,
            english: res.english,
          }
        : { status: "error", error: res.error },
    );
}

const OUTCOME_MESSAGES: Record<SaveOutcomeValue, (page: number) => string> = {
  created: () => "Sözlüğe eklendi.",
  occurrence_added: (page) => `Sayfa ${page} bu kelimenin karşılaşmalarına eklendi.`,
  already_recorded: () => "Bu sayfa zaten kayıtlı.",
};

/**
 * Kısayol (S) ve "Kaydet" düğmesi.
 *  - Yeni kelime: seçili Türkçe karşılık ve kelime türüyle birlikte sözlüğe eklenir.
 *  - Sözlükte olan kelime: kart yalnızca anlamı gösterir; kısayol bu sayfayı kelimenin
 *    karşılaşmalarına sessizce ekler (duplicate oluşmaz, anlam değişmez).
 */
export async function saveCurrentSelection() {
  const { selection: sel, save, lookup, meaningDraft, posDraft } = store.getState();
  if (!sel || save.status === "saving" || lookup?.status === "loading") return;
  if (lookup?.status === "ready" && !lookup.vocabulary && lookup.english === "not_english") return;
  const isNew = lookup?.status === "ready" && !lookup.vocabulary;
  store.getState().setSave({ status: "saving" });

  const res = await saveWordAction({
    word: sel.word,
    pdfId: sel.pdfId,
    pageNumber: sel.pageNumber,
    sentence: sel.sentence,
    meaning: isNew ? meaningDraft : null,
    partOfSpeech: isNew ? posDraft : null,
  }).catch(() => ({ ok: false as const, error: "Sunucuya ulaşılamadı." }));
  if (!isCurrent(sel)) return;

  if (!res.ok) {
    store.getState().setSave({ status: "error", error: res.error });
    return;
  }
  const current = store.getState().lookup;
  store.getState().setLookup({
    status: "ready",
    vocabulary: res.vocabulary,
    recordedOnThisPage: true,
    translation: current?.status === "ready" ? current.translation : null,
    english: "english",
  });
  store.getState().setSave({ status: "done", outcome: res.outcome, message: OUTCOME_MESSAGES[res.outcome](sel.pageNumber) });
  if (res.outcome === "created") {
    useLexicon.getState().add(sel.normalizedWord);
    flyToVocabulary(sel.word);
    if (useUiStore.getState().soundOn) sfx.match();
  }
}
