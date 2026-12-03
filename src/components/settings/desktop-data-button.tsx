"use client";

import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

type DesktopBridge = { isDesktop: true; openDataFolder: () => Promise<string> };

const noopSubscribe = () => () => {};
const getBridge = () => (window as unknown as { vocabDesktop?: DesktopBridge }).vocabDesktop ?? null;

/** Yalnızca masaüstü uygulamasında görünür: veri klasörünü Dosya Gezgini'nde açar. */
export function DesktopDataButton() {
  const bridge = useSyncExternalStore(noopSubscribe, getBridge, () => null);
  if (!bridge) return null;
  return (
    <Button variant="secondary" size="sm" onClick={() => void bridge.openDataFolder()}>
      Veri klasörünü aç
    </Button>
  );
}
