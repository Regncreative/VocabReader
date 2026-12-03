import { isPartOfSpeech } from "@/lib/vocabulary";
import type { DictionaryEntry, DictionaryProvider, TranslationGroup } from "./index";

/**
 * Google Çeviri (translate.googleapis.com, client=gtx) — resmi olmayan, anahtarsız uç nokta.
 * İngilizce → Türkçe; tek kelimelerde kelime türüne göre sözlük karşılıkları da döner (dt=bd).
 * Resmi bir API olmadığı için ileride değişebilir/engellenebilir; hata durumunda uygulama elle
 * girişle devam eder.
 */

const ENDPOINT = "https://translate.googleapis.com/translate_a/single";
const TIMEOUT_MS = 5000;
const MAX_TERMS = 6;

/**
 * Yanıt biçimi (dizi tabanlı):
 *   [0] = [[çeviri, kaynak, ...], ...]     → cümle parçaları
 *   [1] = [[tür, [terimler...], ...], ...] → sözlük karşılıkları (tek kelimede)
 */
export function parseGoogleResponse(json: unknown): DictionaryEntry | null {
  if (!Array.isArray(json)) return null;

  const segments = Array.isArray(json[0]) ? (json[0] as unknown[]) : [];
  const main = segments
    .map((seg) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : ""))
    .join("")
    .trim();

  const alternatives: TranslationGroup[] = [];
  if (Array.isArray(json[1])) {
    for (const group of json[1] as unknown[]) {
      if (!Array.isArray(group) || !Array.isArray(group[1])) continue;
      const pos = typeof group[0] === "string" && group[0] ? group[0].toLowerCase() : null;
      const terms = (group[1] as unknown[])
        .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
        .map((t) => t.trim())
        .slice(0, MAX_TERMS);
      if (terms.length > 0) alternatives.push({ partOfSpeech: pos, terms });
    }
  }

  const meaning = main || alternatives[0]?.terms[0] || "";
  if (!meaning) return null;

  const firstPos = alternatives[0]?.partOfSpeech ?? null;
  return {
    meaning,
    alternatives,
    partOfSpeech: firstPos && isPartOfSpeech(firstPos) ? firstPos : null,
    source: "google",
  };
}

async function fetchJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (VocabReader; personal use)" },
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Çeviri servisi yanıt vermedi (HTTP ${res.status})`);
  return res.json();
}

/** sl=auto yanıtında [2] tespit edilen dildir ("en", "tr", "sk" …). */
export function parseDetection(json: unknown): { language: string | null; translation: string } | null {
  if (!Array.isArray(json)) return null;
  const segments = Array.isArray(json[0]) ? (json[0] as unknown[]) : [];
  const translation = segments
    .map((seg) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : ""))
    .join("")
    .trim();
  return { language: typeof json[2] === "string" ? json[2] : null, translation };
}

/**
 * dt=md + dt=ex yanıtı: [12] = [[tür, [[tanım, id, örnek], ...], ...], ...] (İngilizce tanımlar),
 * [13] = [[[örnek (<b>kelime</b> ile), ...], ...]] (örnek cümleler).
 */
export function parseDetails(json: unknown): { definition: string | null; examples: string[] } | null {
  if (!Array.isArray(json)) return null;
  let definition: string | null = null;
  const examples: string[] = [];
  const clean = (s: string) => s.replace(/<\/?b>/g, "").replace(/\s+/g, " ").trim();
  if (Array.isArray(json[12])) {
    for (const group of json[12] as unknown[]) {
      if (!Array.isArray(group) || !Array.isArray(group[1])) continue;
      for (const d of group[1] as unknown[]) {
        if (!Array.isArray(d)) continue;
        if (!definition && typeof d[0] === "string") definition = clean(d[0]);
        if (typeof d[2] === "string") examples.push(clean(d[2]));
      }
    }
  }
  if (Array.isArray(json[13]) && Array.isArray(json[13][0])) {
    for (const ex of json[13][0] as unknown[]) {
      if (Array.isArray(ex) && typeof ex[0] === "string") examples.push(clean(ex[0]));
    }
  }
  const unique = [...new Set(examples.filter((e) => e.length >= 12 && e.length <= 200))];
  return definition || unique.length ? { definition, examples: unique.slice(0, 5) } : null;
}

export const googleTranslateProvider: DictionaryProvider = {
  id: "google",
  name: "Google Çeviri",
  async details(word, signal) {
    return parseDetails(await fetchJson(`${ENDPOINT}?client=gtx&sl=en&tl=tr&dt=md&dt=ex&q=${encodeURIComponent(word)}`, signal));
  },
  async detect(word, signal) {
    return parseDetection(await fetchJson(`${ENDPOINT}?client=gtx&sl=auto&tl=tr&dt=t&q=${encodeURIComponent(word)}`, signal));
  },
  async translateSentence(sentence, signal) {
    const parsed = parseDetection(
      await fetchJson(`${ENDPOINT}?client=gtx&sl=en&tl=tr&dt=t&q=${encodeURIComponent(sentence)}`, signal),
    );
    return parsed?.translation || null;
  },
  async lookup(word, signal) {
    const url = `${ENDPOINT}?client=gtx&sl=en&tl=tr&dt=t&dt=bd&q=${encodeURIComponent(word)}`;
    const timeout = AbortSignal.timeout(TIMEOUT_MS);
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (VocabReader; personal use)" },
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Çeviri servisi yanıt vermedi (HTTP ${res.status})`);
    const entry = parseGoogleResponse(await res.json());
    // Çevrilemeyen kelimeler aynen geri döner; bunu "bulunamadı" say
    if (entry && entry.meaning.toLocaleLowerCase("tr") === word.toLocaleLowerCase("tr") && entry.alternatives.length === 0) {
      return null;
    }
    return entry;
  },
};
