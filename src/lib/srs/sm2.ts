/**
 * SM-2 aralıklı tekrar algoritması (SuperMemo 2, P. Wozniak, 1987) — saf fonksiyon.
 *
 * Kalite (q) 0–5:
 *   q < 3  → hatırlanamadı: tekrar sayısı sıfırlanır, 1 gün sonra yeniden sorulur
 *   q ≥ 3  → hatırlandı: 1 gün → 6 gün → önceki aralık × kolaylık katsayısı
 * Kolaylık katsayısı (EF): EF' = EF + (0.1 − (5−q)(0.08 + (5−q)·0.02)), en az 1.3.
 *
 * Uygulamadaki cevaplar şu kalitelere eşlenir (bkz. QUALITY): Bilemedim = 2, Bildim = 4.
 * Bildim (q=4) EF'yi değiştirmez; Bilemedim (q=2) EF'yi 0.32 düşürür.
 */

export const MIN_EASE_FACTOR = 1.3;
export const DEFAULT_EASE_FACTOR = 2.5;
const DAY_MS = 86_400_000;

export const QUALITY = {
  forgot: 2,
  remembered: 4,
} as const;

export type Sm2State = {
  easeFactor: number;
  /** gün */
  interval: number;
  repetitions: number;
};

export const INITIAL_SM2_STATE: Sm2State = {
  easeFactor: DEFAULT_EASE_FACTOR,
  interval: 0,
  repetitions: 0,
};

export function applySm2(state: Sm2State, quality: number): Sm2State {
  if (!Number.isInteger(quality) || quality < 0 || quality > 5) {
    throw new RangeError(`SM-2 kalite puanı 0–5 arasında bir tam sayı olmalı (gelen: ${quality})`);
  }

  let { interval, repetitions } = state;
  if (quality >= 3) {
    if (repetitions === 0) interval = 1;
    else if (repetitions === 1) interval = 6;
    else interval = Math.round(interval * state.easeFactor);
    repetitions += 1;
  } else {
    repetitions = 0;
    interval = 1;
  }

  const q = 5 - quality;
  const easeFactor = Math.max(MIN_EASE_FACTOR, round2(state.easeFactor + (0.1 - q * (0.08 + q * 0.02))));
  return { easeFactor, interval, repetitions };
}

export function nextReviewDate(from: Date, intervalDays: number): Date {
  return new Date(from.getTime() + intervalDays * DAY_MS);
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}
