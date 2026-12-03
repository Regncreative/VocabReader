/**
 * Yazma oyunları için saf yardımcılar (Yaz, Boşluk Doldur, Cümle Kur). Test edilebilir.
 */
import { lexiconCandidates, tokenize } from "@/lib/lexicon";

export const WRITE_ROUND = 10;

/** Karşılaştırma için sadeleştirme: küçük harf, tipografik kesme işareti, kenar boşlukları. */
export function normalizeAnswer(s: string): string {
  return s.normalize("NFKC").replace(/[‘’ʼ]/g, "'").trim().replace(/\s+/g, " ").toLowerCase();
}

/** Yazılan cevap doğru mu? Beklenen biçim ya da (verilmişse) taban kelime kabul edilir. */
export function isCorrectAnswer(input: string, expected: string, base?: string): boolean {
  const a = normalizeAnswer(input);
  if (!a) return false;
  return a === normalizeAnswer(expected) || (!!base && a === normalizeAnswer(base));
}

/** Harf ipucu: açılan harfler görünür, diğerleri "_" (boşluk ve tire korunur). */
export function hintMask(word: string, revealed: number): string[] {
  let shown = 0;
  return [...word].map((ch) => {
    if (!/\p{L}/u.test(ch)) return ch;
    shown++;
    return shown <= revealed ? ch : "_";
  });
}

/** Her cevaptaki harf durumu (yeşil: doğru yerde, sarı: kelimede var, gri: yok) — Wordle benzeri. */
export function letterFeedback(guess: string, answer: string): ("hit" | "near" | "miss")[] {
  const g = [...normalizeAnswer(guess)];
  const a = [...normalizeAnswer(answer)];
  const result: ("hit" | "near" | "miss")[] = g.map(() => "miss");
  const left = new Map<string, number>();
  a.forEach((ch, i) => {
    if (g[i] === ch) result[i] = "hit";
    else left.set(ch, (left.get(ch) ?? 0) + 1);
  });
  g.forEach((ch, i) => {
    if (result[i] === "hit") return;
    const n = left.get(ch) ?? 0;
    if (n > 0) {
      result[i] = "near";
      left.set(ch, n - 1);
    }
  });
  return result;
}

/** Yaz oyunu puanı: 15 XP, her ipucu −4, ikinci denemede yarısı; en az 3. */
export function spellPoints(hints: number, attempt: 1 | 2): number {
  const base = Math.max(3, 15 - hints * 4);
  return attempt === 1 ? base : Math.max(3, Math.round(base / 2));
}

export type Cloze = { before: string; answer: string; after: string };

/** Cümlede kelimenin (ya da çekimli biçiminin) geçtiği yeri boşluğa çevirir. Yoksa null. */
export function makeCloze(sentence: string, key: string): Cloze | null {
  const k = key.toLowerCase();
  for (const t of tokenize(sentence)) {
    if (lexiconCandidates(t.text).includes(k)) {
      return { before: sentence.slice(0, t.start), answer: t.text, after: sentence.slice(t.end) };
    }
  }
  return null;
}

/** Cümle Kur: cümlenin kelimeleri (noktalama hariç). Çok kısa/uzun cümleler oyuna alınmaz. */
export function sentenceWords(sentence: string): string[] | null {
  const words = tokenize(sentence).map((t) => t.text);
  return words.length >= 3 && words.length <= 14 ? words : null;
}

/** Kurulan dizilim doğru mu? (büyük/küçük harf duyarsız) */
export function isCorrectOrder(built: readonly string[], words: readonly string[]): boolean {
  return built.length === words.length && built.every((w, i) => normalizeAnswer(w) === normalizeAnswer(words[i]));
}
