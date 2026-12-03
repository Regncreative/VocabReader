/**
 * Öğrenme modu sabitleri ve saf yardımcılar (istemci + sunucu).
 */

export const LEARNING_MODES = ["flashcard", "en-tr", "tr-en"] as const;
export type LearningMode = (typeof LEARNING_MODES)[number];

export const MODE_LABELS: Record<LearningMode, { title: string; short: string; description: string }> = {
  flashcard: {
    title: "Flashcard",
    short: "Flashcard",
    description: "Kelimeyi gör, anlamını hatırlamaya çalış, kartı çevir ve kendini değerlendir.",
  },
  "en-tr": {
    title: "İngilizce → Türkçe",
    short: "EN → TR",
    description: "İngilizce kelimenin Türkçe karşılığını dört seçenek arasından bul.",
  },
  "tr-en": {
    title: "Türkçe → İngilizce",
    short: "TR → EN",
    description: "Türkçe anlamı verilen İngilizce kelimeyi dört seçenek arasından bul.",
  },
};

/** Veritabanındaki ReviewMode değerleri */
export const MODE_TO_DB = { flashcard: "FLASHCARD", "en-tr": "EN_TR", "tr-en": "TR_EN" } as const;

export function parseMode(value: unknown): LearningMode | null {
  return LEARNING_MODES.includes(value as LearningMode) ? (value as LearningMode) : null;
}

/** Test modları için kelimenin Türkçe anlamı girilmiş olmalı. */
export const modeNeedsMeaning = (mode: LearningMode) => mode !== "flashcard";

/** Günde en fazla kaç yeni kelime tekrar sırasına alınır. */
export const NEW_WORDS_PER_DAY = 10;
/** Bir oturumda en fazla kaç kart. Kalanlar bir sonraki oturuma kalır. */
export const SESSION_MAX_CARDS = 50;
/** Tekrar aralığı bu kadar güne ulaşan kelime otomatik "Öğrenildi" olur. */
export const LEARNED_INTERVAL_DAYS = 21;
/** Çoktan seçmeli testte seçenek sayısı */
export const CHOICE_COUNT = 4;

/** Yerel saatle günün başlangıcı (uygulama aynı bilgisayarda çalışır). */
export function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

const key = (s: string) => s.trim().toLocaleLowerCase("tr");

/**
 * Doğru cevap + havuzdan farklı (büyük/küçük harf duyarsız) yanlış seçenekler.
 * Havuzda yeterli farklı seçenek yoksa null döner (test yapılamaz).
 */
export function buildChoices(
  answer: string,
  pool: readonly string[],
  count = CHOICE_COUNT,
  random: () => number = Math.random,
): string[] | null {
  const seen = new Set([key(answer)]);
  const distractors: string[] = [];
  for (const option of shuffle(pool, random)) {
    const k = key(option);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    distractors.push(option.trim());
    if (distractors.length === count - 1) break;
  }
  if (distractors.length < count - 1) return null;
  return shuffle([answer.trim(), ...distractors], random);
}

/**
 * Dizgeden tohumlanan deterministik rastgele sayı üreteci (mulberry32).
 * Seçenek sırası sunucu ve istemcide aynı olsun diye (hydration uyuşmazlığı olmasın) kullanılır.
 */
export function seededRandom(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** "3 gün sonra", "yarın" gibi kısa aralık metni */
export function formatInterval(days: number): string {
  if (days <= 0) return "bugün";
  if (days === 1) return "yarın";
  if (days < 30) return `${days} gün sonra`;
  const months = Math.round(days / 30);
  return months < 12 ? `${months} ay sonra` : `${Math.round(days / 365)} yıl sonra`;
}
