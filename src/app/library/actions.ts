"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/server/db";
import { deletePdf } from "@/server/services/pdf-service";

export async function deletePdfAction(id: string): Promise<{ ok: boolean; error?: string }> {
  if (typeof id !== "string" || id.length === 0) return { ok: false, error: "Geçersiz istek." };
  try {
    const db = await getDb();
    const deleted = await deletePdf(db, id);
    revalidatePath("/", "layout");
    return deleted ? { ok: true } : { ok: false, error: "PDF bulunamadı; zaten silinmiş olabilir." };
  } catch (error) {
    console.error("[library] PDF silinemedi", error);
    return { ok: false, error: "PDF silinemedi. Lütfen tekrar dene." };
  }
}
