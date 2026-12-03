import type { PrismaClient } from "@/generated/prisma/client";
import { normalizeWord } from "@/lib/normalize";
import { getDictionaryProvider, type DictionaryProvider, type TranslationGroup } from "@/server/dictionary";

export type TranslationResult =
  | {
      status: "ok";
      meaning: string;
      alternatives: TranslationGroup[];
      partOfSpeech: string | null;
      source: string;
      cached: boolean;
    }
  /** Servis kelimeyi tanımadı */
  | { status: "not_found" }
  /** Çeviri kapalı, internet yok ya da servis hata verdi (önbellekte de yok) */
  | { status: "unavailable"; reason: string };

function parseAlternatives(json: string): TranslationGroup[] {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? (v as TranslationGroup[]) : [];
  } catch {
    return [];
  }
}

/**
 * Kelimenin anlık çevirisi. Önce yerel önbelleğe bakar; yoksa sağlayıcıya gider ve başarılı
 * sonucu önbelleğe yazar. Hatalar önbelleğe yazılmaz (bir sonraki seçimde tekrar denenir).
 */
export async function getTranslation(
  db: PrismaClient,
  word: string,
  options: { provider?: DictionaryProvider | null } = {},
): Promise<TranslationResult> {
  const key = normalizeWord(word);
  if (!key) return { status: "not_found" };

  const hit = await db.translationCache.findUnique({ where: { normalizedWord: key } });
  if (hit) {
    return {
      status: "ok",
      meaning: hit.translation,
      alternatives: parseAlternatives(hit.alternatives),
      partOfSpeech: hit.partOfSpeech,
      source: hit.source,
      cached: true,
    };
  }

  const provider = options.provider !== undefined ? options.provider : await getDictionaryProvider();
  if (!provider) return { status: "unavailable", reason: "Anlık çeviri kapalı." };

  let entry;
  try {
    entry = await provider.lookup(key);
  } catch {
    return { status: "unavailable", reason: "Çeviri alınamadı (internet bağlantısı yok ya da servis yanıt vermedi)." };
  }
  if (!entry) return { status: "not_found" };

  const data = {
    translation: entry.meaning,
    alternatives: JSON.stringify(entry.alternatives),
    partOfSpeech: entry.partOfSpeech,
    source: entry.source,
  };
  await db.translationCache.upsert({
    where: { normalizedWord: key },
    create: { normalizedWord: key, ...data },
    update: { ...data, fetchedAt: new Date() },
  });
  return { status: "ok", ...entry, cached: false };
}

/**
 * Anlamı boş kelimeleri anlık çeviriyle doldurur (yalnızca boş alanlar; elle girilmiş anlam
 * ezilmez). Oyunların (Quiz, Eşleştir) çalışması için anlam gerekir.
 */
export async function fillMissingMeanings(
  db: PrismaClient,
  options: { limit?: number; provider?: DictionaryProvider | null; delayMs?: number } = {},
): Promise<{ filled: number; failed: number; remaining: number; unavailable: boolean }> {
  // Servis art arda gelen isteklerde 429 (çok fazla istek) döndürür: istekler arasında kısa bekleme
  const delayMs = options.delayMs ?? 350;
  const sleep = (ms: number) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());
  const limit = Math.min(Math.max(1, options.limit ?? 40), 200);
  const words = await db.vocabulary.findMany({
    where: { meaning: null },
    orderBy: { createdAt: "asc" },
    take: limit,
    select: { id: true, word: true, partOfSpeech: true },
  });

  let filled = 0;
  let failed = 0;
  let unavailable = false;
  let first = true;
  for (const w of words) {
    if (!first) await sleep(delayMs);
    first = false;
    let t = await getTranslation(db, w.word, { provider: options.provider });
    if (t.status === "unavailable") {
      // Geçici olabilir (hız sınırı): biraz bekleyip bir kez daha dene
      await sleep(delayMs * 5);
      t = await getTranslation(db, w.word, { provider: options.provider });
    }
    if (t.status !== "ok") {
      failed++;
      if (t.status === "unavailable") {
        unavailable = true;
        break; // internet yoksa diğerlerini denemenin anlamı yok
      }
      continue;
    }
    const res = await db.vocabulary.updateMany({
      where: { id: w.id, meaning: null },
      data: { meaning: t.meaning, ...(w.partOfSpeech ? {} : t.partOfSpeech ? { partOfSpeech: t.partOfSpeech } : {}) },
    });
    filled += res.count;
  }
  const remaining = await db.vocabulary.count({ where: { meaning: null } });
  return { filled, failed, remaining, unavailable };
}
