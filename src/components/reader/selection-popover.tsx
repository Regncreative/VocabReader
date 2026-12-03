"use client";

import { SelectionCard } from "./selection-card";

export const POPOVER_WIDTH = 336;

/** Seçimin hemen altında açılan aksiyon kartı. Okumayı bölmeden, metnin yanında belirir. */
export function SelectionPopover({ word, x, y }: { word: string; x: number; y: number }) {
  return (
    <div
      role="dialog"
      aria-label={`Seçilen kelime: ${word}`}
      data-selection-popover=""
      className="absolute z-20 rounded-xl bg-elevated p-4 text-left shadow-popover animate-pop-in"
      style={{ left: x, top: y, width: POPOVER_WIDTH, transform: "translateX(-50%)" }}
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
    >
      <SelectionCard compact />
    </div>
  );
}
