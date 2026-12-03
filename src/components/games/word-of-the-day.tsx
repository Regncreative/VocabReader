"use client";

import Link from "next/link";
import { useState } from "react";
import { HighlightedSentence } from "@/components/reader/highlighted-sentence";
import { cn } from "@/lib/cn";

export type WordOfTheDayData = {
  id: string;
  word: string;
  meaning: string | null;
  partOfSpeech: string | null;
  exampleSentence: string | null;
};

/** Dashboard'daki "Günün kelimesi" kartı: önce kelime, tıklayınca 3B çevrilip anlamı. */
export function WordOfTheDay({ word }: { word: WordOfTheDayData }) {
  const [flipped, setFlipped] = useState(false);
  return (
    <div className="perspective h-full min-h-[208px]">
      <div
        className={cn(
          "relative h-full min-h-[208px] w-full preserve-3d transition-transform duration-[600ms] [transition-timing-function:cubic-bezier(0.3,1.3,0.5,1)]",
          flipped && "rotate-y-180",
        )}
      >
        {/* Ön yüz */}
        <button
          type="button"
          onClick={() => setFlipped(true)}
          aria-label="Günün kelimesinin anlamını göster"
          tabIndex={flipped ? -1 : 0}
          className="game-surface group absolute inset-0 flex flex-col overflow-hidden rounded-xl p-6 text-left ring-1 ring-line outline-none backface-hidden focus-visible:ring-4 focus-visible:ring-game-b/30"
        >
          <div className="flex w-full items-center justify-between">
            <span className="rounded-full bg-game-b px-2.5 py-0.5 text-2xs font-bold text-white">Günün kelimesi</span>
            <span className="text-2xs text-faint transition-colors group-hover:text-game-b">çevir ↻</span>
          </div>
          <div className="flex flex-1 flex-col justify-center">
            <div className="break-words font-serif text-[40px] font-semibold leading-none tracking-tight text-game-ink">
              {word.word}
            </div>
            {word.partOfSpeech ? <div className="mt-2 text-xs text-muted">{word.partOfSpeech}</div> : null}
          </div>
          <div className="text-xs text-muted">Anlamını hatırlıyor musun? Karta dokun.</div>
        </button>

        {/* Arka yüz */}
        <div className="absolute inset-0 flex flex-col overflow-hidden rounded-xl bg-game-b p-6 text-white rotate-y-180 backface-hidden">
          <button
            type="button"
            onClick={() => setFlipped(false)}
            aria-label="Kelime tarafına çevir"
            tabIndex={flipped ? 0 : -1}
            className="flex flex-1 flex-col text-left outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <div className="flex w-full items-center justify-between text-2xs font-semibold text-white/75">
              <span className="font-serif text-[14px]">{word.word}</span>
              <span>{word.partOfSpeech ?? ""}</span>
            </div>
            <div className="flex flex-1 flex-col justify-center">
              <div className="text-[28px] font-bold leading-tight">{word.meaning ?? "Anlamı henüz girilmemiş"}</div>
              {word.exampleSentence ? (
                <p className="mt-3 line-clamp-2 font-serif text-[14px] leading-snug text-white/85 [&_mark]:rounded [&_mark]:bg-white/25 [&_mark]:px-0.5 [&_mark]:text-white">
                  <HighlightedSentence sentence={word.exampleSentence} word={word.word} />
                </p>
              ) : null}
            </div>
          </button>
          <Link
            href={`/vocabulary?word=${word.id}`}
            tabIndex={flipped ? 0 : -1}
            className="mt-2 self-start rounded-lg bg-white/20 px-2.5 py-1 text-2xs font-semibold hover:bg-white/30"
          >
            Sözlükte aç →
          </Link>
        </div>
      </div>
    </div>
  );
}
