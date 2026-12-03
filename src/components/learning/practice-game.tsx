"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { practiceAnswerAction } from "@/app/learning/actions";
import {
  FloatingPoints,
  GameButton,
  GameLinkButton,
  GameShell,
  ResultScreen,
  SpeakButton,
  useFloatingPoints,
  useSfx,
} from "@/components/games/game-kit";
import { HighlightedSentence } from "@/components/reader/highlighted-sentence";
import { Button, Kbd } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { GAME_INFO, XP } from "@/lib/gamification";
import { seededRandom } from "@/lib/learning";
import { nextRound, requeue, shuffleIds } from "@/lib/practice-deck";
import { isPartOfSpeech, PART_OF_SPEECH_LABELS } from "@/lib/vocabulary";
import type { PracticeCard } from "@/server/services/practice-service";

type FlipGame = "flip" | "forgettable";

/** Doğru cevap XP'si: 10 + seri bonusu (en fazla +10). */
const flipPoints = (comboBefore: number) => XP.flipCorrect + Math.min(comboBefore, 5) * 2;

/**
 * Kart Çevir / Forgettable Words: kelime önde, anlam arkada (3B çevirme).
 * Bildim → kart sağa uçar, Bilemedim → sola uçar ve Forgettable listesine girer.
 * Cevaplar anında kaydedilir; ekran sunucuyu beklemez (hata olursa bildirilir).
 */
export function PracticeGame({ game, cards, seed }: { game: FlipGame; cards: PracticeCard[]; seed: string }) {
  const info = GAME_INFO[game];
  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const allIds = useMemo(() => cards.map((c) => c.id), [cards]);
  const play = useSfx();
  const floats = useFloatingPoints();

  // İlk sıra sunucudan gelen tohumla karıştırılır: sunucu ve istemci aynı sırayı üretir (hydration)
  const [queue, setQueue] = useState<string[]>(() =>
    game === "flip" ? nextRound(allIds, null, seededRandom(seed)) : shuffleIds(allIds, seededRandom(seed)),
  );
  const [flipped, setFlipped] = useState(false);
  const [exit, setExit] = useState<"left" | "right" | null>(null);
  const [stats, setStats] = useState({ known: 0, forgot: 0, score: 0, combo: 0, bestCombo: 0 });
  const [forgettable, setForgettable] = useState<Set<string>>(
    () => new Set(cards.filter((c) => c.isForgettable).map((c) => c.id)),
  );
  const [error, setError] = useState<string | null>(null);
  const [showSummary, setShowSummary] = useState(false);
  const startedAt = useRef(0);

  const currentId = queue[0];
  const card = currentId ? byId.get(currentId) : undefined;
  const cleared = game === "forgettable" && queue.length === 0;
  const answered = stats.known + stats.forgot;

  const flip = useCallback(() => {
    if (exit) return;
    if (!startedAt.current) startedAt.current = performance.now();
    play("flip");
    setFlipped((f) => !f);
  }, [exit, play]);

  const answer = useCallback(
    (known: boolean) => {
      if (!card || !flipped || exit) return;
      const id = card.id;
      const points = known ? flipPoints(stats.combo) : 0;

      void practiceAnswerAction({ vocabularyId: id, known, game, points })
        .then((res) => {
          if (!res.ok) setError(res.error);
        })
        .catch(() => setError("Son cevap kaydedilemedi (sunucuya ulaşılamadı)."));

      const combo = known ? stats.combo + 1 : 0;
      if (known) {
        play(combo > 0 && combo % 5 === 0 ? "combo" : "correct");
        floats.push(`+${points}`);
      } else {
        play("wrong");
        floats.push(game === "forgettable" ? "Tekrar!" : "Forgettable'a eklendi", "bad");
      }
      setStats((s) => ({
        known: s.known + (known ? 1 : 0),
        forgot: s.forgot + (known ? 0 : 1),
        score: s.score + points,
        combo,
        bestCombo: Math.max(s.bestCombo, combo),
      }));
      setForgettable((prev) => {
        const next = new Set(prev);
        if (!known) next.add(id);
        else if (game === "forgettable") next.delete(id);
        return next;
      });
      setExit(known ? "right" : "left");

      // Uçma animasyonu bittikten sonra sıradaki kart
      setTimeout(() => {
        setQueue((q) => {
          let rest = q.slice(1);
          if (!known) rest = requeue(rest, id, 3);
          if (game === "flip" && rest.length === 0) rest = nextRound(allIds, id);
          return rest;
        });
        setFlipped(false);
        setExit(null);
      }, 260);
    },
    [card, flipped, exit, stats.combo, game, allIds, play, floats],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (showSummary || cleared || !card || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable=true]")) return;
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        flip();
      } else if (flipped && (e.key === "1" || e.key === "ArrowLeft")) {
        e.preventDefault();
        answer(false);
      } else if (flipped && (e.key === "2" || e.key === "ArrowRight")) {
        e.preventDefault();
        answer(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showSummary, cleared, card, flipped, flip, answer]);

  if (cleared || showSummary) {
    const accuracy = answered > 0 ? stats.known / answered : 0;
    const stars = cleared ? 3 : accuracy >= 0.9 ? 3 : accuracy >= 0.7 ? 2 : answered > 0 ? 1 : 0;
    return (
      <GameShell title={info.title} subtitle="Özet">
        <ResultScreen
          title={cleared ? "Liste temizlendi!" : accuracy >= 0.7 ? "Harika gidiyorsun!" : "İyi antrenman!"}
          message={
            cleared
              ? "Forgettable Words listesindeki bütün kelimeleri bildin."
              : `${answered} kartın %${Math.round(accuracy * 100)} kadarını bildin.`
          }
          score={stats.score}
          scoreLabel="XP kazandın"
          stars={stars}
          stats={[
            { label: "Bildim", value: stats.known, tone: "good" },
            { label: "Bilemedim", value: stats.forgot, tone: "bad" },
            { label: "En iyi seri", value: stats.bestCombo },
          ]}
          actions={
            <>
              {!cleared ? (
                <GameButton tone="b" onClick={() => setShowSummary(false)}>
                  Devam et
                </GameButton>
              ) : null}
              {game === "flip" && forgettable.size > 0 ? (
                <GameLinkButton href={GAME_INFO.forgettable.href} tone="a">
                  Forgettable · {forgettable.size}
                </GameLinkButton>
              ) : null}
              <GameLinkButton href="/learning" tone="plain">
                Oyunlara dön
              </GameLinkButton>
            </>
          }
        />
      </GameShell>
    );
  }

  if (!card) return null;
  const isForgettable = forgettable.has(card.id);
  const pos = card.partOfSpeech
    ? isPartOfSpeech(card.partOfSpeech)
      ? PART_OF_SPEECH_LABELS[card.partOfSpeech]
      : card.partOfSpeech
    : null;

  return (
    <GameShell
      title={info.title}
      subtitle={game === "flip" ? `${cards.length} kelime · sınırsız` : `${queue.length} kelime kaldı`}
      score={stats.score}
      combo={stats.combo}
      right={
        <Button size="sm" variant="ghost" onClick={() => setShowSummary(true)} disabled={answered === 0}>
          Bitir
        </Button>
      }
    >
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center px-5 pb-10 pt-[5vh]">
        <div className="mb-4 flex items-center gap-4 text-xs font-semibold tabular-nums">
          <span className="rounded-full bg-game-c/12 px-2.5 py-1 text-game-c">✓ {stats.known}</span>
          <span className="rounded-full bg-game-a/12 px-2.5 py-1 text-game-a">✗ {stats.forgot}</span>
          {game === "flip" ? (
            <span className="rounded-full bg-game-ink/6 px-2.5 py-1 text-muted">Forgettable {forgettable.size}</span>
          ) : null}
          <SpeakButton text={card.word} className="h-7 w-7 rounded-lg" />
        </div>

        <div className="relative w-full">
          <FloatingPoints items={floats.items} className="top-6" />
          {/* Destenin arkasındaki kartlar */}
          <div className="absolute inset-x-6 top-3 h-full rounded-[28px] bg-elevated/60 ring-1 ring-line" aria-hidden="true" />
          <div className="absolute inset-x-3 top-1.5 h-full rounded-[28px] bg-elevated/80 ring-1 ring-line" aria-hidden="true" />

          <div key={`${card.id}:${answered}`} className="relative animate-deal">
          <div
            className={cn(
              "relative perspective transition-[translate,rotate,opacity] duration-[260ms] ease-in",
              exit === "right" && "translate-x-[120%] rotate-12 opacity-0",
              exit === "left" && "-translate-x-[120%] -rotate-12 opacity-0",
            )}
          >
            <button
              type="button"
              onClick={flip}
              aria-label={flipped ? "Kartı kelime tarafına çevir" : "Kartı çevir, anlamı göster"}
              className="group relative block h-[340px] w-full cursor-pointer rounded-[28px] text-left outline-none focus-visible:ring-4 focus-visible:ring-game-b/40 sm:h-[360px]"
            >
              <div
                className={cn(
                  "relative h-full w-full preserve-3d transition-transform duration-500 [transition-timing-function:cubic-bezier(0.3,1.3,0.5,1)]",
                  flipped && "rotate-y-180",
                )}
              >
                {/* Ön yüz: kelime */}
                <div className="absolute inset-0 flex flex-col overflow-hidden rounded-[28px] bg-elevated shadow-[0_18px_40px_-18px_rgb(40_20_120/0.35)] ring-1 ring-line backface-hidden">
                  <div className="h-2.5 bg-gradient-to-r from-game-b via-game-a to-game-d" />
                  <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
                    {isForgettable ? (
                      <span className="mb-4 rounded-full bg-game-a/12 px-2.5 py-0.5 text-2xs font-semibold text-game-a">
                        Forgettable{card.forgottenCount > 0 ? ` · ${card.forgottenCount}×` : ""}
                      </span>
                    ) : null}
                    <h2 className="break-words font-serif text-[44px] font-semibold leading-[1.08] tracking-tight text-game-ink sm:text-[52px]">
                      {card.word}
                    </h2>
                    {pos ? <p className="mt-3 text-xs font-medium tracking-wide text-faint">{pos}</p> : null}
                  </div>
                  <div className="pb-5 text-center text-xs text-muted transition-colors group-hover:text-game-b">
                    Çevirmek için dokun · <Kbd>Boşluk</Kbd>
                  </div>
                </div>

                {/* Arka yüz: anlam */}
                <div className="absolute inset-0 flex flex-col overflow-hidden rounded-[28px] bg-game-b text-white shadow-[0_18px_40px_-18px_rgb(40_20_120/0.5)] rotate-y-180 backface-hidden">
                  <div className="flex items-center justify-between px-6 pt-5 text-xs font-medium text-white/70">
                    <span className="font-serif text-[15px] text-white/90">{card.word}</span>
                    {pos ? <span className="tracking-wide">{pos}</span> : null}
                  </div>
                  <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
                    {card.meaning ? (
                      <p className="text-[30px] font-bold leading-tight sm:text-[34px]">{card.meaning}</p>
                    ) : (
                      <p className="text-[15px] text-white/85">Türkçe anlamı girilmemiş.</p>
                    )}
                    {card.definition ? <p className="mt-2 text-[13px] text-white/75">{card.definition}</p> : null}
                    {card.exampleSentence ? (
                      <p className="mt-5 line-clamp-3 max-w-sm rounded-2xl bg-white/12 px-4 py-3 font-serif text-[15px] leading-snug text-white/90 [&_mark]:rounded [&_mark]:bg-white/25 [&_mark]:px-0.5 [&_mark]:text-white">
                        <HighlightedSentence sentence={card.exampleSentence} word={card.word} />
                      </p>
                    ) : null}
                  </div>
                  <div className="pb-5 text-center text-xs text-white/60">Bildin mi?</div>
                </div>
              </div>
            </button>
          </div>
          </div>
        </div>

        {!card.meaning && flipped ? (
          <p className="mt-3 text-center text-xs text-muted">
            <Link href={`/vocabulary?word=${card.id}`} className="font-medium text-game-b hover:underline">
              Anlamı şimdi ekle
            </Link>{" "}
            ya da Learning&apos;deki “Otomatik doldur” ile çevir.
          </p>
        ) : null}

        <div className="mt-8 grid w-full grid-cols-2 gap-3">
          <GameButton tone="a" onClick={() => answer(false)} disabled={!flipped || !!exit} className="h-14">
            Bilemedim <Kbd className="bg-white/20 text-white">1</Kbd>
          </GameButton>
          <GameButton tone="c" onClick={() => answer(true)} disabled={!flipped || !!exit} className="h-14">
            Bildim <Kbd className="bg-white/20 text-white">2</Kbd>
          </GameButton>
        </div>
        <p className="mt-3 h-4 text-center text-2xs text-faint">
          {!flipped ? "Önce kartı çevir, sonra cevapla." : "← Bilemedim · Bildim →"}
        </p>

        {error ? (
          <p role="alert" className="mt-4 text-center text-[13px] text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </GameShell>
  );
}
