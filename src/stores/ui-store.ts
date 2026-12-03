"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/**
 * Arayüz durumu (yalnızca istemci). Kalıcı veri burada tutulmaz — o veritabanındadır.
 * Tercihler localStorage'da saklanır; SSR ile uyumsuzluk olmasın diye hydration elle yapılır
 * (bkz. components/layout/ui-store-hydrator.tsx).
 */
type UiState = {
  rightPanelOpen: boolean;
  setRightPanelOpen: (open: boolean) => void;
  toggleRightPanel: () => void;
  /**
   * Odak modu (çalışma oturumu / oyun): sidebar ve sağ panel gizlenir. Kalıcı değildir.
   * Sayaçlıdır: sayfa geçişinde yeni sayfanın açması eskinin kapatmasından önce gelse de doğru kalır.
   */
  focusMode: boolean;
  focusCount: number;
  enterFocus: () => void;
  leaveFocus: () => void;
  /** Oyun ses efektleri */
  soundOn: boolean;
  toggleSound: () => void;
};

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      rightPanelOpen: true,
      setRightPanelOpen: (open) => set({ rightPanelOpen: open }),
      toggleRightPanel: () => set((s) => ({ rightPanelOpen: !s.rightPanelOpen })),
      focusMode: false,
      focusCount: 0,
      enterFocus: () => set((s) => ({ focusCount: s.focusCount + 1, focusMode: true })),
      leaveFocus: () =>
        set((s) => {
          const focusCount = Math.max(0, s.focusCount - 1);
          return { focusCount, focusMode: focusCount > 0 };
        }),
      soundOn: true,
      toggleSound: () => set((s) => ({ soundOn: !s.soundOn })),
    }),
    {
      name: "vocab-reader:ui",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ rightPanelOpen: s.rightPanelOpen, soundOn: s.soundOn }),
      skipHydration: true,
    },
  ),
);
