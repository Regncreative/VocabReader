import type { PrismaClient } from "@/generated/prisma/client";
import { makeCloze, sentenceWords } from "@/lib/write-games";
import { getDictionaryProvider, type DictionaryProvider } from "@/server/dictionary";

/**
 * Cümle oyunları (Boşluk Doldur, Cümle Kur) için örnek cümleler ve cümle çevirileri.
 * Kaynak sırası: kelimenin örnek cümlesi → okurken kaydedildiği PDF cümlesi.
 * Örneği olmayan kelimelere çeviri servisinden İngilizce tanım ve örnek getirilebilir.
 */

export type SentenceCard = {
  vocabularyId: string;
  word: string;
  normalizedWord: string;
  meaning: string | null;
  sentence: string;
};

/** Sözlük örnekleri küçük harfle ve noktasız gelir: "the plan failed" → "The plan failed." */
export function prettySentence(s: string): string {
  const t = s.trim();
  return t.charAt(0).toUpperCase() + t.slice(1) + (/[.!?…"”]$/.test(t) ? "" : ".");
}

const sleep = (ms: number) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());

/** Cümlesi olan kelimeler (cümle kelimeyi gerçekten içeriyorsa). */
export async function getSentenceCards(db: PrismaClient, limit = 400): Promise<SentenceCard[]> {
  const rows = await db.vocabulary.findMany({
    where: { OR: [{ exampleSentence: { not: null } }, { occurrences: { some: { contextSentence: { not: null } } } }] },
    take: limit,
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      word: true,
      normalizedWord: true,
      meaning: true,
      exampleSentence: true,
      occurrences: { where: { contextSentence: { not: null } }, take: 1, select: { contextSentence: true } },
    },
  });
  return rows.flatMap((r) => {
    const candidates = [r.exampleSentence, r.occurrences[0]?.contextSentence].filter((s): s is string => !!s);
    const sentence = candidates.map((s) => s.replace(/\s+/g, " ").trim()).find((s) => makeCloze(s, r.normalizedWord));
    return sentence
      ? [{ vocabularyId: r.id, word: r.word, normalizedWord: r.normalizedWord, meaning: r.meaning, sentence }]
      : [];
  });
}

export async function countSentenceCards(db: PrismaClient) {
  return (await getSentenceCards(db, 2000)).length;
}

/**
 * Örnek cümlesi olmayan tek kelimelere İngilizce tanım + örnek getirir (yalnızca boş alanlar).
 * Servis hız sınırına takılmasın diye istekler arasında bekler.
 */
export async function fillMissingExamples(
  db: PrismaClient,
  options: { limit?: number; delayMs?: number; provider?: DictionaryProvider | null } = {},
): Promise<{ filled: number; failed: number; unavailable: boolean }> {
  const provider = options.provider !== undefined ? options.provider : await getDictionaryProvider();
  if (!provider?.details) return { filled: 0, failed: 0, unavailable: true };
  const delayMs = options.delayMs ?? 350;
  const words = await db.vocabulary.findMany({
    where: { exampleSentence: null, NOT: { normalizedWord: { contains: " " } } },
    orderBy: [{ cefr: "asc" }, { id: "asc" }],
    take: Math.min(Math.max(1, options.limit ?? 25), 100),
    select: { id: true, normalizedWord: true, definition: true },
  });

  let filled = 0;
  let failed = 0;
  for (const [i, w] of words.entries()) {
    if (i > 0) await sleep(delayMs);
    let details;
    try {
      details = await provider.details(w.normalizedWord);
    } catch {
      await sleep(delayMs * 5);
      try {
        details = await provider.details(w.normalizedWord);
      } catch {
        return { filled, failed, unavailable: true };
      }
    }
    const raw = details?.examples.find((e) => makeCloze(e, w.normalizedWord) && sentenceWords(e));
    const example = raw ? prettySentence(raw) : undefined;
    if (!details || (!example && !details.definition)) {
      failed++;
      continue;
    }
    await db.vocabulary.update({
      where: { id: w.id },
      data: {
        ...(example ? { exampleSentence: example } : {}),
        ...(!w.definition && details.definition ? { definition: details.definition } : {}),
      },
    });
    if (example) filled++;
    else failed++;
  }
  return { filled, failed, unavailable: false };
}

const sentenceKey = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 500);

/** Cümleleri Türkçeye çevirir (önce önbellek). Çevrilemeyenler sonuçta yer almaz. */
export async function translateSentences(
  db: PrismaClient,
  sentences: readonly string[],
  options: { provider?: DictionaryProvider | null; delayMs?: number; maxFetch?: number } = {},
): Promise<Map<string, string>> {
  const keys = [...new Set(sentences.map(sentenceKey))];
  const cached = await db.sentenceTranslation.findMany({ where: { sentence: { in: keys } } });
  const out = new Map(cached.map((c) => [c.sentence, c.translation]));
  const provider = options.provider !== undefined ? options.provider : await getDictionaryProvider();
  if (!provider?.translateSentence) return out;

  let fetched = 0;
  for (const key of keys) {
    if (out.has(key) || fetched >= (options.maxFetch ?? 12)) continue;
    if (fetched > 0) await sleep(options.delayMs ?? 250);
    fetched++;
    try {
      const tr = await provider.translateSentence(key);
      if (!tr) continue;
      await db.sentenceTranslation.upsert({
        where: { sentence: key },
        create: { sentence: key, translation: tr, source: provider.id },
        update: { translation: tr, fetchedAt: new Date() },
      });
      out.set(key, tr);
    } catch {
      break; // internet yok / hız sınırı: önbellektekilerle devam
    }
  }
  return out;
}

export { sentenceKey };
