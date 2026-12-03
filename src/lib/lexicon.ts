/**
 * Okuyucudaki sözlük vurgusu için saf yardımcılar (istemci + sunucu, test edilebilir).
 *
 *  - tokenize: metindeki kelimeleri konumlarıyla bulur.
 *  - lexiconCandidates: çekimli biçimden olası taban biçimlere (works → work, studied → study).
 *    Kayıt/duplicate kuralı değişmez (orada kök bulma yok); bu yalnızca vurgulama ve görülme sayımı içindir.
 *  - highlightAlpha: görülme sayısına göre sarı vurgunun opaklığı.
 */

export type Token = { text: string; start: number; end: number };

const WORD_RE = /\p{L}[\p{L}'’-]*\p{L}|\p{L}/gu;

export function tokenize(text: string): Token[] {
  const out: Token[] = [];
  for (const m of text.matchAll(WORD_RE)) {
    out.push({ text: m[0], start: m.index ?? 0, end: (m.index ?? 0) + m[0].length });
  }
  return out;
}

const VOWELS = new Set(["a", "e", "i", "o", "u"]);

/** Çekimli biçim için denenecek adaylar, en olasıdan başlayarak (ilk aday kelimenin kendisi). */
export function lexiconCandidates(token: string): string[] {
  const w = token.toLowerCase().replace(/’/g, "'");
  const out = [w];
  const add = (s: string) => {
    if (s.length >= 2 && !out.includes(s)) out.push(s);
  };
  if (w.endsWith("'s")) add(w.slice(0, -2));
  if (w.endsWith("ies") && w.length > 4) add(w.slice(0, -3) + "y");
  if (w.endsWith("es")) add(w.slice(0, -2));
  if (w.endsWith("s") && !w.endsWith("ss")) add(w.slice(0, -1));
  if (w.endsWith("ied") && w.length > 4) add(w.slice(0, -3) + "y");
  if (w.endsWith("ed")) {
    const stem = w.slice(0, -2);
    add(stem);
    add(stem + "e");
    if (stem.length > 2 && stem.at(-1) === stem.at(-2) && !VOWELS.has(stem.at(-1)!)) add(stem.slice(0, -1));
    add(w.slice(0, -1)); // used → use
  }
  if (w.endsWith("ing") && w.length > 4) {
    const stem = w.slice(0, -3);
    add(stem);
    add(stem + "e");
    if (stem.length > 2 && stem.at(-1) === stem.at(-2) && !VOWELS.has(stem.at(-1)!)) add(stem.slice(0, -1));
  }
  if (w.endsWith("er") && w.length > 4) add(w.slice(0, -2));
  if (w.endsWith("est") && w.length > 5) add(w.slice(0, -3));
  if (w.endsWith("ly") && w.length > 4) add(w.slice(0, -2));
  return out;
}

/** Sözlükte bulunan ilk aday biçim (yoksa null). */
export function findInLexicon<T>(token: string, lexicon: ReadonlyMap<string, T>): { key: string; value: T } | null {
  for (const c of lexiconCandidates(token)) {
    const value = lexicon.get(c);
    if (value !== undefined) return { key: c, value };
  }
  return null;
}

export const SEEN_FADE_START = 10;
export const SEEN_HIDE_AT = 500;
const MAX_ALPHA = 0.5;
const MIN_ALPHA = 0.06;

/**
 * Sarı vurgu opaklığı: 10 kereye kadar tam; 10–500 arasında logaritmik olarak azalır;
 * 500 ve üstünde vurgu yok (artık "bilinen" kelime).
 */
export function highlightAlpha(seen: number): number {
  if (!Number.isFinite(seen) || seen <= SEEN_FADE_START) return MAX_ALPHA;
  if (seen >= SEEN_HIDE_AT) return 0;
  const t = Math.log(seen / SEEN_FADE_START) / Math.log(SEEN_HIDE_AT / SEEN_FADE_START);
  return Math.round((MAX_ALPHA - (MAX_ALPHA - MIN_ALPHA) * t) * 1000) / 1000;
}
