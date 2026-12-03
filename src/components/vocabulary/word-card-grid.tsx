"use client";

import Link from "next/link";
import { useState } from "react";
import { StatusBadge } from "@/components/ui/status-badge";
import { ArrowRightIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import type { VocabularyStatusValue } from "@/lib/vocabulary";
import { wordColor } from "./word-chip-card";

export type WordCardItem = {
  id: string;
  word: string;
  meaning: string | null;
  partOfSpeech: string | null;
  status: VocabularyStatusValue;
  occurrenceCount: number;
  href: string;
  source: string | null;
  selected: boolean;
};

/** Sözlük kart görünümü: kartlar sırayla "dağıtılır", tıklayınca çevrilip anlamı gösterir. */
export function WordCardGrid({ items }: { items: WordCardItem[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 @xl:grid-cols-3 @4xl:grid-cols-4 @6xl:grid-cols-5">
      {items.map((w, i) => (
        <li key={w.id} className="animate-deal" style={{ animationDelay: `${Math.min(i, 24) * 28}ms` }}>
          <WordCard item={w} />
        </li>
      ))}
    </ul>
  );
}


function WordCard({ item }: { item: WordCardItem }) {
  const [flipped, setFlipped] = useState(false);
  const accent = wordColor(item.word).band;

  return (
    <div className="perspective h-44">
      <div
        className={cn(
          "relative h-full w-full preserve-3d transition-transform duration-500 [transition-timing-function:cubic-bezier(0.3,1.3,0.5,1)]",
          flipped && "rotate-y-180",
        )}
      >
        {/* Ön yüz */}
        <button
          type="button"
          onClick={() => setFlipped(true)}
          aria-label={`${item.word}: anlamını göster`}
          className={cn(
            "group absolute inset-0 flex flex-col overflow-hidden rounded-2xl bg-elevated text-left ring-1 backface-hidden",
            "shadow-xs transition-[box-shadow,translate] duration-200 hover:-translate-y-0.5 hover:shadow-popover",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
            item.selected ? "ring-accent" : "ring-line",
          )}
        >
          <div className={cn("h-1.5 bg-gradient-to-r", accent)} />
          <div className="flex flex-1 flex-col p-4">
            <div className="flex items-start justify-between gap-2">
              <span className="text-2xs text-faint">{item.partOfSpeech ?? ""}</span>
              <StatusBadge status={item.status} />
            </div>
            <div className="flex flex-1 items-center">
              <span className="line-clamp-2 break-words font-serif text-[24px] font-semibold leading-tight text-fg">
                {item.word}
              </span>
            </div>
            <div className="flex items-center justify-between text-2xs text-faint">
              <span className="truncate">{item.occurrenceCount > 1 ? `${item.occurrenceCount} kez görüldü` : (item.source ?? "")}</span>
              <span className="shrink-0 opacity-0 transition-opacity group-hover:opacity-100">Çevir ↻</span>
            </div>
          </div>
        </button>

        {/* Arka yüz */}
        <div
          className={cn(
            "absolute inset-0 flex flex-col overflow-hidden rounded-2xl bg-gradient-to-br p-4 text-white shadow-popover rotate-y-180 backface-hidden",
            accent,
          )}
        >
          <button
            type="button"
            onClick={() => setFlipped(false)}
            aria-label={`${item.word}: kelime tarafına çevir`}
            className="flex flex-1 flex-col text-left outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            tabIndex={flipped ? 0 : -1}
          >
            <span className="font-serif text-[13px] text-white/80">{item.word}</span>
            <span className="mt-auto line-clamp-3 break-words text-[20px] font-bold leading-snug">
              {item.meaning ?? <span className="text-[14px] font-medium text-white/80">Anlamı girilmemiş</span>}
            </span>
          </button>
          <Link
            href={item.href}
            scroll={false}
            tabIndex={flipped ? 0 : -1}
            className="mt-3 inline-flex items-center gap-1 self-start rounded-lg bg-white/20 px-2.5 py-1 text-2xs font-semibold hover:bg-white/30"
          >
            Detay <ArrowRightIcon size={12} />
          </Link>
        </div>
      </div>
    </div>
  );
}
