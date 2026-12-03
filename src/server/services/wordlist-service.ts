import type { PrismaClient } from "@/generated/prisma/client";
import { normalizeWord } from "@/lib/normalize";
import oxford3000 from "@/data/oxford-3000.json";

/**
 * Hazır kelime listeleri. Oxford 3000: en sık kullanılan İngilizce kelimeler; Türkçe anlam, kelime
 * türü ve CEFR seviyesi (A1–C1) ile birlikte uygulamayla gelir (çevrimdışı yüklenir).
 */
export type WordListEntry = { word: string; meaning: string | null; partOfSpeech: string | null; cefr: string | null };

export const OXFORD_3000 = oxford3000 as WordListEntry[];

/**
 * Listeyi sözlüğe ekler. Zaten olan kelimeler (normalizedWord) tekrar eklenmez; onların yalnızca
 * boş alanları (anlam, tür, seviye) doldurulur. Elle girilmiş veri ezilmez.
 */
export async function importWordList(
  db: PrismaClient,
  entries: readonly WordListEntry[] = OXFORD_3000,
  origin = "oxford3000",
): Promise<{ added: number; updated: number; skipped: number }> {
  const seen = new Set<string>();
  const clean = entries.flatMap((e) => {
    const key = normalizeWord(e.word);
    if (!key || seen.has(key)) return [];
    seen.add(key);
    return [{ ...e, key }];
  });

  const existing = await db.vocabulary.findMany({
    where: { normalizedWord: { in: clean.map((e) => e.key) } },
    select: { id: true, normalizedWord: true, meaning: true, partOfSpeech: true, cefr: true },
  });
  const byKey = new Map(existing.map((v) => [v.normalizedWord, v]));

  const toCreate = clean.filter((e) => !byKey.has(e.key));
  for (let i = 0; i < toCreate.length; i += 500) {
    await db.vocabulary.createMany({
      data: toCreate.slice(i, i + 500).map((e) => ({
        word: e.word.trim(),
        normalizedWord: e.key,
        meaning: e.meaning,
        partOfSpeech: e.partOfSpeech,
        cefr: e.cefr,
        origin,
      })),
    });
  }

  let updated = 0;
  for (const e of clean) {
    const v = byKey.get(e.key);
    if (!v) continue;
    const data = {
      ...(v.meaning ? {} : e.meaning ? { meaning: e.meaning } : {}),
      ...(v.partOfSpeech ? {} : e.partOfSpeech ? { partOfSpeech: e.partOfSpeech } : {}),
      ...(v.cefr ? {} : e.cefr ? { cefr: e.cefr } : {}),
    };
    if (Object.keys(data).length === 0) continue;
    await db.vocabulary.update({ where: { id: v.id }, data });
    updated++;
  }

  return { added: toCreate.length, updated, skipped: clean.length - toCreate.length - updated };
}

/** Tüm kelimeleri siler (karşılaşmalar, öğrenme durumu, tekrar ve oyun kayıtları cascade ile gider). */
export async function deleteAllVocabulary(db: PrismaClient): Promise<{ deleted: number }> {
  const [, res] = await db.$transaction([db.gameScore.deleteMany(), db.vocabulary.deleteMany()]);
  return { deleted: res.count };
}
