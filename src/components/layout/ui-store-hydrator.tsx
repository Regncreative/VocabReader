"use client";

import { useEffect } from "react";
import { useLearningPrefs, useReaderPrefs } from "@/stores/reader-store";
import { useUiStore } from "@/stores/ui-store";

const STORAGE_KEY = "vocab-reader:ui";
const WIDE_SCREEN_PX = 1280;
/** Bu genişliğin altında panel içeriğin üzerine açılır (lg). */
const OVERLAY_BELOW_PX = 1024;

/** localStorage'daki arayüz tercihlerini mount sonrasında yükler (SSR uyumsuzluğunu önler). */
export function UiStoreHydrator() {
  useEffect(() => {
    let hasStoredPrefs = false;
    try {
      hasStoredPrefs = window.localStorage.getItem(STORAGE_KEY) !== null;
    } catch {
      // localStorage erişilemezse varsayılanlarla devam et
    }
    void useUiStore.persist.rehydrate();
    void useReaderPrefs.persist.rehydrate();
    void useLearningPrefs.persist.rehydrate();
    // Dar ekranda panel içeriği kapatır: açılışta her zaman kapalı başlar.
    // Orta genişlikte ise yalnızca ilk açılışta kapalı başlar.
    if (window.innerWidth < OVERLAY_BELOW_PX || (!hasStoredPrefs && window.innerWidth < WIDE_SCREEN_PX)) {
      useUiStore.getState().setRightPanelOpen(false);
    }
  }, []);

  return null;
}
