"use server";

import { getDb } from "@/server/db";
import { getLexicon, recordPageView } from "@/server/services/exposure-service";

type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

/** Okuyucu için sözlük: [normalizedWord, görülme sayısı] çiftleri. */
export async function getLexiconAction(): Promise<Result<{ entries: [string, number][] }>> {
  try {
    const db = await getDb();
    return { ok: true, entries: await getLexicon(db) };
  } catch (error) {
    console.error("[reader]", error);
    return { ok: false, error: "Sözlük yüklenemedi." };
  }
}

/** Okunan sayfadaki sözlük kelimelerinin görülme sayısını artırır (sayfa başına günde bir kez). */
export async function recordPageViewAction(input: {
  pdfId: string;
  pageNumber: number;
  counts: Record<string, number>;
}): Promise<Result<{ counted: boolean; seen: Record<string, number> }>> {
  if (
    typeof input?.pdfId !== "string" ||
    !Number.isInteger(input.pageNumber) ||
    input.pageNumber < 1 ||
    typeof input.counts !== "object" ||
    input.counts === null
  ) {
    return { ok: false, error: "Geçersiz istek." };
  }
  try {
    const db = await getDb();
    return { ok: true, ...(await recordPageView(db, input)) };
  } catch (error) {
    console.error("[reader]", error);
    return { ok: false, error: "Görülme sayısı kaydedilemedi." };
  }
}
