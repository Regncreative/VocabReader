/**
 * Kelime alanlarıyla ilgili ortak sabitler (istemci + sunucu).
 */

export const VOCABULARY_STATUSES = ["NEW", "LEARNING", "LEARNED"] as const;
export type VocabularyStatusValue = (typeof VOCABULARY_STATUSES)[number];

export const PARTS_OF_SPEECH = [
  "noun",
  "verb",
  "adjective",
  "adverb",
  "pronoun",
  "preposition",
  "conjunction",
  "interjection",
  "phrase",
  "other",
] as const;
export type PartOfSpeech = (typeof PARTS_OF_SPEECH)[number];

export const PART_OF_SPEECH_LABELS: Record<PartOfSpeech, string> = {
  noun: "noun · isim",
  verb: "verb · fiil",
  adjective: "adjective · sıfat",
  adverb: "adverb · zarf",
  pronoun: "pronoun · zamir",
  preposition: "preposition · edat",
  conjunction: "conjunction · bağlaç",
  interjection: "interjection · ünlem",
  phrase: "phrase · kalıp",
  other: "other · diğer",
};

export const FIELD_LIMITS = {
  meaning: 300,
  definition: 1000,
  exampleSentence: 1000,
} as const;

/** Vocabulary sayfasındaki filtreler. "due" bir durum değil, tekrar zamanı gelmiş kelimelerdir. */
export const VOCABULARY_FILTERS = ["all", "new", "learning", "learned", "due", "forgettable"] as const;
export type VocabularyFilter = (typeof VOCABULARY_FILTERS)[number];

export const FILTER_LABELS: Record<VocabularyFilter, string> = {
  all: "Tümü",
  new: "Yeni",
  learning: "Öğreniliyor",
  learned: "Öğrenildi",
  due: "Tekrar edilecek",
  forgettable: "Forgettable",
};

export function parseFilter(value: unknown): VocabularyFilter {
  return VOCABULARY_FILTERS.includes(value as VocabularyFilter) ? (value as VocabularyFilter) : "all";
}

export function isPartOfSpeech(value: unknown): value is PartOfSpeech {
  return PARTS_OF_SPEECH.includes(value as PartOfSpeech);
}

export function isVocabularyStatus(value: unknown): value is VocabularyStatusValue {
  return VOCABULARY_STATUSES.includes(value as VocabularyStatusValue);
}

/** Kelimenin kısa özeti (okuyucu kartı, sağ panel). */
export type WordSummary = {
  id: string;
  word: string;
  normalizedWord: string;
  meaning: string | null;
  definition: string | null;
  partOfSpeech: string | null;
  status: VocabularyStatusValue;
  occurrenceCount: number;
};
