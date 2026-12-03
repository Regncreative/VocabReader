"use client";

import { useEffect } from "react";
import { useUiStore } from "@/stores/ui-store";

/** Bulunduğu sayfa açık kaldıkça odak modunu açar (sidebar ve sağ panel gizlenir). */
export function FocusMode() {
  useEffect(() => {
    const { enterFocus, leaveFocus } = useUiStore.getState();
    enterFocus();
    return leaveFocus;
  }, []);
  return null;
}
