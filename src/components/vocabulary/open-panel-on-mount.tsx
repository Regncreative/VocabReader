"use client";

import { useEffect } from "react";
import { useUiStore } from "@/stores/ui-store";

/** Bir kelime seçildiğinde sağ panel kapalıysa açar (detay görünmeden kalmasın). */
export function OpenPanelOnMount({ trigger }: { trigger: string }) {
  const setOpen = useUiStore((s) => s.setRightPanelOpen);
  useEffect(() => {
    setOpen(true);
  }, [trigger, setOpen]);
  return null;
}
