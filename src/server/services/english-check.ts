import type { PrismaClient } from "@/generated/prisma/client";
import { findInLexicon } from "@/lib/lexicon";
import { normalizeWord } from "@/lib/normalize";
import { getDictionaryProvider, type DictionaryProvider } from "@/server/dictionary";
import type { TranslationResult } from "./translation-service";
import { OXFORD_3000 } from "./wordlist-service";

export type EnglishCheck = "english" | "not_english" | "unknown";

let oxfordSet: Map<string, true> | null = null;
function oxford() {
  if (!oxfordSet) {
    oxfordSet = new Map();
    for (const e of OXFORD_3000) {
      const k = normalizeWord(e.word);
      if (k) oxfordSet.set(k, true);
    }
  }
  return oxfordSet;
}

/**
 * Kelime İngilizce mi? Sözlüğe yalnızca İngilizce kelimeler eklenir.
 *  1. Oxford 3000'de (ya da çekimli biçimi) → İngilizce
 *  2. Çeviri servisinde sözlük karşılıkları var → İngilizce
 *  3. Servis kelimeyi hiç tanımıyor (çeviri yok) → İngilizce anlamı yok
 *  4. Değilse dil tespiti: tespit edilen dil İngilizce değilse ya da kelime çevrilmeden aynen
 *     dönüyorsa (özel isim, başka dil) → İngilizce değil
 * İnternet yokken ya da servis kapalıyken doğrulanamaz → "unknown" (kayda izin verilir).
 */
export async function checkEnglish(
  db: PrismaClient,
  word: string,
  options: { translation?: TranslationResult | null; provider?: DictionaryProvider | null } = {},
): Promise<EnglishCheck> {
  const key = normalizeWord(word);
  if (!key) return "not_english";
  if (!/^[a-z][a-z' -]*$/i.test(key)) return "not_english"; // Latin dışı harfler, rakamlar, ç/ğ/ş vb.
  if (key.includes(" ")) return "english"; // kalıp ifadeler denetlenmez
  if (findInLexicon(key, oxford())) return "english";

  const t = options.translation;
  if (t?.status === "ok" && t.alternatives.length > 0) return "english";
  // Servis kelimeyi tanımıyor (çeviri yok, sözlük karşılığı yok) → İngilizce anlamı yok
  if (t?.status === "not_found") return "not_english";

  const provider = options.provider !== undefined ? options.provider : await getDictionaryProvider();
  if (!provider?.detect) return "unknown";
  try {
    const d = await provider.detect(key);
    if (!d) return "unknown";
    const same = d.translation.trim().toLowerCase() === key;
    return d.language === "en" && !same ? "english" : "not_english";
  } catch {
    return "unknown";
  }
}

/** Sözlükte zaten varsa denetim gerekmez. */
export async function isKnownWord(db: PrismaClient, word: string) {
  const key = normalizeWord(word);
  if (!key) return false;
  return (await db.vocabulary.count({ where: { normalizedWord: key } })) > 0;
}
