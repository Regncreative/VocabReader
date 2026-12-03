"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { WordSummary } from "@/lib/vocabulary";

export const ZOOM_STEPS = [0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3] as const;
export const MIN_ZOOM = ZOOM_STEPS[0];
export const MAX_ZOOM = ZOOM_STEPS[ZOOM_STEPS.length - 1];

export function clampZoom(z: number) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 100) / 100));
}

export function nextZoomStep(current: number, direction: 1 | -1): number {
  if (direction > 0) return ZOOM_STEPS.find((s) => s > current + 0.001) ?? MAX_ZOOM;
  return [...ZOOM_STEPS].reverse().find((s) => s < current - 0.001) ?? MIN_ZOOM;
}

/** Okuyucu tercihleri (tüm PDF'ler için ortak, localStorage'da). */
type ReaderPrefs = {
  fitWidth: boolean;
  zoom: number;
  setZoom: (zoom: number) => void;
  setFitWidth: (fit: boolean) => void;
};

export const useReaderPrefs = create<ReaderPrefs>()(
  persist(
    (set) => ({
      fitWidth: true,
      zoom: 1,
      setZoom: (zoom) => set({ zoom: clampZoom(zoom), fitWidth: false }),
      setFitWidth: (fitWidth) => set({ fitWidth }),
    }),
    {
      name: "vocab-reader:reader",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ fitWidth: s.fitWidth, zoom: s.zoom }),
      skipHydration: true,
    },
  ),
);

/** PDF'te seçilen ve algılanan kelime (kalıcı değil). */
export type ReaderSelection = {
  pdfId: string;
  pdfName: string;
  pageNumber: number;
  /** Noktalama temizlenmiş, harf büyüklüğü korunmuş hâl */
  word: string;
  /** Duplicate anahtarı */
  normalizedWord: string;
  sentence: string | null;
};

/** Anlık çeviri sonucu (sunucudaki TranslationResult ile aynı biçim). */
export type TranslationState =
  | {
      status: "ok";
      meaning: string;
      alternatives: { partOfSpeech: string | null; terms: string[] }[];
      partOfSpeech: string | null;
      source: string;
      cached: boolean;
    }
  | { status: "not_found" }
  | { status: "unavailable"; reason: string };

/** Seçilen kelimenin sözlükteki durumu ve anlık çevirisi (sunucudan sorgulanır). */
export type LookupState =
  | { status: "loading" }
  | {
      status: "ready";
      vocabulary: WordSummary | null;
      recordedOnThisPage: boolean;
      /** Kelime sözlükte ve anlamı girilmişse null (servise gidilmez) */
      translation: TranslationState | null;
      /** Yeni kelime İngilizce mi? "not_english" ise sözlüğe eklenemez */
      english: "english" | "not_english" | "unknown";
    }
  | { status: "error"; error: string };

export type SaveState =
  | { status: "idle" }
  | { status: "saving" }
  | { status: "done"; outcome: SaveOutcomeValue; message: string }
  | { status: "error"; error: string };

export type SaveOutcomeValue = "created" | "occurrence_added" | "already_recorded";

type SelectionState = {
  selection: ReaderSelection | null;
  lookup: LookupState | null;
  save: SaveState;
  /** Kaydedilecek Türkçe karşılık (çeviriden seçilir ya da elle yazılır) */
  meaningDraft: string;
  posDraft: string | null;
  /** Yeni seçim: sözlük durumu, taslak ve önceki kayıt mesajı sıfırlanır */
  setSelection: (s: ReaderSelection | null) => void;
  setLookup: (l: LookupState) => void;
  setSave: (s: SaveState) => void;
  setDraft: (meaning: string, pos?: string | null) => void;
};

export const useReaderSelection = create<SelectionState>()((set) => ({
  selection: null,
  lookup: null,
  save: { status: "idle" },
  meaningDraft: "",
  posDraft: null,
  setSelection: (selection) =>
    set({
      selection,
      lookup: selection ? { status: "loading" } : null,
      save: { status: "idle" },
      meaningDraft: "",
      posDraft: null,
    }),
  setLookup: (lookup) =>
    set(() => {
      // Çeviri geldiyse önerilen anlamı taslağa koy
      if (lookup.status === "ready" && lookup.translation?.status === "ok") {
        return { lookup, meaningDraft: lookup.translation.meaning, posDraft: lookup.translation.partOfSpeech };
      }
      return { lookup };
    }),
  setSave: (save) => set({ save }),
  setDraft: (meaningDraft, posDraft) =>
    set((s) => ({ meaningDraft, posDraft: posDraft === undefined ? s.posDraft : posDraft })),
}));

/** Learning sayfasında son seçilen çalışma modu (localStorage). */
type LearningPrefs = { mode: "flashcard" | "en-tr" | "tr-en"; setMode: (m: LearningPrefs["mode"]) => void };

export const useLearningPrefs = create<LearningPrefs>()(
  persist(
    (set) => ({ mode: "flashcard", setMode: (mode) => set({ mode }) }),
    {
      name: "vocab-reader:learning",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ mode: s.mode }),
      skipHydration: true,
    },
  ),
);
