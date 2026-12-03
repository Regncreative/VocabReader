"use client";

import { useRouter } from "next/navigation";
import { create } from "zustand";

export type UploadError = { filename: string; message: string; existingId?: string };

type UploadState = {
  busy: string | null;
  errors: UploadError[];
  set: (s: Partial<Pick<UploadState, "busy" | "errors">>) => void;
};

/** Yükleme durumu buton ve sürükle-bırak alanı arasında paylaşılır. */
const useUploadStore = create<UploadState>()((set) => ({
  busy: null,
  errors: [],
  set: (s) => set(s),
}));

async function uploadOne(file: File): Promise<{ id: string } | UploadError> {
  if (file.type && file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
    return { filename: file.name, message: "Yalnızca PDF dosyaları eklenebilir." };
  }
  try {
    const res = await fetch("/api/pdfs", {
      method: "POST",
      headers: { "Content-Type": "application/pdf", "x-file-name": encodeURIComponent(file.name) },
      body: file,
    });
    const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string; existingId?: string };
    if (res.ok && data.id) return { id: data.id };
    return {
      filename: file.name,
      message: data.error ?? `Yükleme başarısız (HTTP ${res.status}).`,
      existingId: data.existingId,
    };
  } catch {
    return { filename: file.name, message: "Sunucuya ulaşılamadı." };
  }
}

/**
 * PDF yükleme. Tek dosya başarıyla eklenirse doğrudan okuyucuda açılır; birden fazla dosyada
 * liste yenilenir ve sorunlu dosyalar ayrıca gösterilir.
 */
export function usePdfUpload() {
  const router = useRouter();
  const busy = useUploadStore((s) => s.busy);
  const errors = useUploadStore((s) => s.errors);
  const set = useUploadStore((s) => s.set);

  const upload = async (files: File[]) => {
    if (files.length === 0 || useUploadStore.getState().busy) return;
    set({ errors: [] });
    const ok: string[] = [];
    const failed: UploadError[] = [];
    for (const [i, file] of files.entries()) {
      set({ busy: files.length > 1 ? `${i + 1}/${files.length} yükleniyor…` : "Yükleniyor…" });
      const r = await uploadOne(file);
      if ("id" in r) ok.push(r.id);
      else failed.push(r);
    }
    // Tek dosya ve zaten kütüphanede: hata göstermek yerine mevcut PDF'i aç
    if (files.length === 1 && failed.length === 1 && failed[0].existingId) {
      set({ busy: null, errors: [] });
      router.push(`/reader/${failed[0].existingId}`);
      return;
    }
    set({ busy: null, errors: failed });
    if (ok.length === 1 && failed.length === 0) router.push(`/reader/${ok[0]}`);
    else router.refresh();
  };

  return { upload, busy, errors, clearErrors: () => set({ errors: [] }) };
}
