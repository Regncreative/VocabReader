"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/server/db";
import { deleteAllVocabulary, importWordList } from "@/server/services/wordlist-service";

type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

function revalidateAll() {
  for (const p of ["/", "/vocabulary", "/learning", "/statistics", "/settings", "/library"]) revalidatePath(p);
}

/** Oxford 3000 listesini sözlüğe ekler (var olan kelimeler tekrar eklenmez). */
export async function importOxfordAction(): Promise<Result<{ added: number; updated: number }>> {
  try {
    const db = await getDb();
    const r = await importWordList(db);
    revalidateAll();
    return { ok: true, added: r.added, updated: r.updated };
  } catch (error) {
    console.error("[wordlist]", error);
    return { ok: false, error: "Liste yüklenemedi." };
  }
}

/** Tüm kelimeleri siler. İstemci iki adımlı onaydan sonra "SIL" doğrulamasıyla çağırır. */
export async function deleteAllWordsAction(confirm: string): Promise<Result<{ deleted: number }>> {
  if (confirm !== "SIL") return { ok: false, error: "Onay eksik." };
  try {
    const db = await getDb();
    const r = await deleteAllVocabulary(db);
    revalidateAll();
    return { ok: true, ...r };
  } catch (error) {
    console.error("[wordlist]", error);
    return { ok: false, error: "Kelimeler silinemedi." };
  }
}
