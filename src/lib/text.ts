/**
 * Metin yardımcıları (saf, istemci + sunucu). PDF metin katmanından seçilen kelimenin
 * içinde geçtiği cümleyi bulmak için kullanılır.
 */

const TERMINATORS = new Set([".", "!", "?", "…"]);
const CLOSERS = new Set(['"', "'", "”", "’", ")", "]"]);

/** Nokta ile bitse de cümle sonu sayılmayan yaygın kısaltmalar (küçük harf, noktasız). */
const ABBREVIATIONS = new Set([
  "mr", "mrs", "ms", "dr", "prof", "sr", "jr", "st", "vs", "etc", "e.g", "i.e", "fig", "no",
  "vol", "pp", "p", "ch", "cf", "approx", "inc", "ltd", "co", "u.s", "u.k",
]);

export const MAX_SENTENCE_LENGTH = 300;

function isSpace(ch: string | undefined): boolean {
  return ch === undefined || /\s/.test(ch);
}

/** text[i] bir cümle sonu mu? (noktalama + isteğe bağlı kapanış + boşluk/metin sonu) */
function isSentenceEnd(text: string, i: number): boolean {
  const ch = text[i];
  if (!TERMINATORS.has(ch)) return false;

  let j = i + 1;
  while (j < text.length && CLOSERS.has(text[j])) j++;
  if (!isSpace(text[j])) return false; // "3.14", "e.g." ortası vb.

  if (ch === ".") {
    // Noktadan önceki kelimeyi al: kısaltma veya tek harf (baş harf) ise cümle sonu değil
    let k = i - 1;
    while (k >= 0 && !isSpace(text[k])) k--;
    const token = text.slice(k + 1, i).replace(/^[("'“‘[]+/, "").toLowerCase();
    if (ABBREVIATIONS.has(token)) return false;
    if (/^\p{L}$/u.test(token)) return false;
  }
  return true;
}

/** Bir sonraki cümle sonundan (kapanış işaretleri dahil) sonraki indeks. */
function endAfterTerminator(text: string, i: number): number {
  let j = i + 1;
  while (j < text.length && CLOSERS.has(text[j])) j++;
  return j;
}

/**
 * [start, end) aralığındaki seçimi içeren cümleyi döndürür. Boşluklar sadeleştirilir.
 * Cümle çok uzunsa seçimin çevresinden kesilip "…" eklenir.
 */
export function extractSentence(
  text: string,
  start: number,
  end: number,
  maxLength = MAX_SENTENCE_LENGTH,
): string | null {
  if (!text || start < 0 || end > text.length || start >= end) return null;

  let from = 0;
  for (let i = start - 1; i >= 0; i--) {
    if (isSentenceEnd(text, i)) {
      from = endAfterTerminator(text, i);
      break;
    }
  }

  let to = text.length;
  for (let i = end; i < text.length; i++) {
    if (isSentenceEnd(text, i)) {
      to = endAfterTerminator(text, i);
      break;
    }
  }

  const raw = text.slice(from, to);
  const sentence = raw.replace(/\s+/g, " ").trim();
  if (!sentence) return null;
  if (sentence.length <= maxLength) return sentence;

  // Uzun cümle: seçimin çevresinde bir pencere al
  const leading = raw.slice(0, start - from).replace(/\s+/g, " ").trimStart();
  const selected = raw.slice(start - from, end - from).replace(/\s+/g, " ");
  const half = Math.max(0, Math.floor((maxLength - selected.length) / 2));

  let left = leading.slice(Math.max(0, leading.length - half));
  if (left.length < leading.length) left = "…" + left.replace(/^\S*\s/, "");

  const trailing = raw.slice(end - from).replace(/\s+/g, " ").trimEnd();
  let right = trailing.slice(0, half);
  if (right.length < trailing.length) right = right.replace(/\s\S*$/, "") + "…";

  return (left + selected + right).trim();
}
