"use client";

import { create } from "zustand";
import { getLexiconAction } from "@/app/reader/actions";

/**
 * Okuyucunun sözlük önbelleği: normalizedWord → görülme sayısı. Okuyucu açılınca bir kez
 * yüklenir; kelime kaydedilince ve sayfa okununca yerinde güncellenir. `version` her
 * değişiklikte artar; sayfalar vurguyu buna göre yeniler.
 */
type LexiconState = {
  map: Map<string, number>;
  version: number;
  status: "idle" | "loading" | "ready" | "error";
  load: () => Promise<void>;
  add: (key: string) => void;
  setSeen: (updates: Record<string, number>) => void;
};

export const useLexicon = create<LexiconState>()((set, get) => ({
  map: new Map(),
  version: 0,
  status: "idle",
  load: async () => {
    if (get().status === "loading") return;
    set({ status: "loading" });
    const res = await getLexiconAction().catch(() => null);
    if (!res || !res.ok) return set({ status: "error" });
    set((s) => ({ map: new Map(res.entries), version: s.version + 1, status: "ready" }));
  },
  add: (key) =>
    set((s) => {
      if (s.map.has(key)) return s;
      const map = new Map(s.map);
      map.set(key, 0);
      return { map, version: s.version + 1 };
    }),
  setSeen: (updates) =>
    set((s) => {
      const keys = Object.keys(updates);
      if (keys.length === 0) return s;
      const map = new Map(s.map);
      for (const k of keys) map.set(k, updates[k]);
      return { map, version: s.version + 1 };
    }),
}));
