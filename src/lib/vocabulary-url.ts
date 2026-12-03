/**
 * /vocabulary URL durumu: q (arama), filter, limit, word (seçili kelime), view (list|cards), letter (a–z).
 * Durum URL'de tutulur: geri/ileri tuşu, yenileme ve bağlantı paylaşımı doğru çalışır.
 */
export type VocabularyParams = {
  q?: string;
  filter?: string;
  limit?: string;
  word?: string;
  view?: string;
  letter?: string;
  sort?: string;
  level?: string;
};

export const LEVELS = ["a1", "a2", "b1", "b2", "c1"] as const;
export function parseLevel(value: string | undefined): (typeof LEVELS)[number] | null {
  return LEVELS.includes(value as (typeof LEVELS)[number]) ? (value as (typeof LEVELS)[number]) : null;
}

export const ALPHABET = "abcdefghijklmnopqrstuvwxyz".split("");

/** Geçerli harf filtresi (tek küçük harf) ya da null */
export function parseLetter(value: string | undefined): string | null {
  const v = value?.toLowerCase();
  return v && ALPHABET.includes(v) ? v : null;
}

export function parseSort(value: string | undefined): "recent" | "az" {
  return value === "az" ? "az" : "recent";
}

export function parseView(value: string | undefined): "list" | "cards" {
  return value === "cards" ? "cards" : "list";
}

export function readVocabularyParams(raw: Record<string, string | string[] | undefined>): VocabularyParams {
  const pick = (k: string) => (typeof raw[k] === "string" ? (raw[k] as string) : undefined);
  return {
    q: pick("q"),
    filter: pick("filter"),
    limit: pick("limit"),
    word: pick("word"),
    view: pick("view"),
    letter: pick("letter"),
    sort: pick("sort"),
    level: pick("level"),
  };
}

export function vocabularyHref(current: VocabularyParams, changes: Partial<Record<keyof VocabularyParams, string | null>>) {
  const merged: Record<string, string | null | undefined> = { ...current, ...changes };
  if (merged.filter === "all") delete merged.filter;
  if (merged.view === "list") delete merged.view;
  if (merged.sort === "recent") delete merged.sort;
  const entries = Object.entries(merged).filter((e): e is [string, string] => typeof e[1] === "string" && e[1] !== "");
  const qs = new URLSearchParams(entries).toString();
  return qs ? `/vocabulary?${qs}` : "/vocabulary";
}
