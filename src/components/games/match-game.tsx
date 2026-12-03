"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { practiceAnswerAction, saveGameScoreAction } from "@/app/learning/actions";
import {
  FloatingPoints,
  GameButton,
  GameLinkButton,
  GameShell,
  ResultScreen,
  useFloatingPoints,
  useSfx,
} from "@/components/games/game-kit";
import { CheckIcon, TimerIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { GAME_INFO, XP } from "@/lib/gamification";
import { buildMatchDeck, matchScore, matchStars, type GameWord } from "@/lib/games";
import { seededRandom } from "@/lib/learning";

/**
 * Hafıza Eşleştir: kapalı kartlar; iki kart aç, kelime ile anlamı eşleşirse açık kalır.
 * Eşleşen her çift XP getirir; yanlış eşleşme Forgettable'a yazılmaz (hafıza hatasıdır, bilgi değil).
 */
export function MatchGame({ words, seed, best }: { words: GameWord[]; seed: string; best: number | null }) {
  const router = useRouter();
  const play = useSfx();
  const floats = useFloatingPoints();
  const tiles = useMemo(() => buildMatchDeck(words, seededRandom(seed)), [words, seed]);
  const pairs = tiles.length / 2;

  const [open, setOpen] = useState<string[]>([]);
  const [matched, setMatched] = useState<Set<string>>(() => new Set());
  const [wrong, setWrong] = useState<string[]>([]);
  const [lastMatch, setLastMatch] = useState<string | null>(null);
  const [moves, setMoves] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [finishedMs, setFinishedMs] = useState<number | null>(null);
  const [result, setResult] = useState<{ isBest: boolean; previousBest: number | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const locked = useRef(false);

  const byKey = useMemo(() => new Map(tiles.map((t) => [t.key, t])), [tiles]);
  const done = finishedMs !== null;
  const elapsedMs = done ? finishedMs : startedAt ? Math.max(0, now - startedAt) : 0;

  useEffect(() => {
    if (!startedAt || done) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [startedAt, done]);

  const reveal = useCallback(
    (key: string) => {
      if (locked.current || done || open.includes(key) || matched.has(byKey.get(key)!.vocabularyId)) return;
      if (!startedAt) {
        const t = Date.now();
        setStartedAt(t);
        setNow(t);
      }
      play("flip");
      const nextOpen = [...open, key];
      setOpen(nextOpen);
      if (nextOpen.length < 2) return;

      setMoves((m) => m + 1);
      const [a, b] = nextOpen.map((k) => byKey.get(k)!);
      if (a.vocabularyId === b.vocabularyId && a.kind !== b.kind) {
        const nextMatched = new Set(matched).add(a.vocabularyId);
        const nextCombo = combo + 1;
        const nextBest = Math.max(bestCombo, nextCombo);
        setBestCombo(nextBest);
        setCombo(nextCombo);
        locked.current = true;
        setTimeout(() => {
          play(nextCombo >= 3 ? "combo" : "match");
          floats.push(`+${XP.matchPair}`);
          setMatched(nextMatched);
          setLastMatch(a.vocabularyId);
          setOpen([]);
          locked.current = false;
          void practiceAnswerAction({ vocabularyId: a.vocabularyId, known: true, game: "match", points: XP.matchPair })
            .then((res) => {
              if (!res.ok) setError(res.error);
            })
            .catch(() => setError("Eşleşme kaydedilemedi (sunucuya ulaşılamadı)."));

          if (nextMatched.size === pairs) {
            const total = Date.now() - (startedAt ?? Date.now());
            const finalMoves = moves + 1;
            setFinishedMs(total);
            void saveGameScoreAction({
              game: "match",
              score: matchScore(pairs, finalMoves, total / 1000),
              correct: pairs,
              total: pairs,
              bestCombo: nextBest,
              durationMs: total,
            })
              .then((res) => {
                if (res.ok) setResult({ isBest: res.isBest, previousBest: res.previousBest });
                else setError(res.error);
              })
              .catch(() => setError("Skor kaydedilemedi."));
          }
        }, 380);
      } else {
        setCombo(0);
        locked.current = true;
        setTimeout(() => {
          play("wrong");
          setWrong(nextOpen);
        }, 450);
        setTimeout(() => {
          setOpen([]);
          setWrong([]);
          locked.current = false;
        }, 1050);
      }
    },
    [done, open, matched, byKey, startedAt, play, combo, bestCombo, floats, pairs, moves],
  );

  const info = GAME_INFO.match;

  if (done) {
    const score = matchScore(pairs, moves, (finishedMs ?? 0) / 1000);
    const stars = matchStars(pairs, moves);
    return (
      <GameShell title={info.title} subtitle="Sonuç">
        <ResultScreen
          title={stars === 3 ? "Fil hafızası!" : stars === 2 ? "Çok iyi!" : "Tamamlandı!"}
          message={`${pairs} çifti ${moves} hamlede, ${formatTime(finishedMs ?? 0)} sürede buldun.`}
          score={score}
          stars={stars}
          isBest={result?.isBest}
          previousBest={result && !result.isBest ? result.previousBest : null}
          stats={[
            { label: "Hamle", value: moves },
            { label: "Süre", value: formatTime(finishedMs ?? 0) },
            { label: "En iyi seri", value: bestCombo, tone: "good" },
          ]}
          actions={
            <>
              <GameButton tone="c" onClick={() => router.refresh()}>
                Tekrar oyna
              </GameButton>
              <GameLinkButton href="/learning" tone="plain">
                Oyunlara dön
              </GameLinkButton>
            </>
          }
        />
        {error ? <p role="alert" className="pb-6 text-center text-[13px] text-danger">{error}</p> : null}
      </GameShell>
    );
  }

  return (
    <GameShell
      title={info.title}
      subtitle={`${matched.size} / ${pairs} çift`}
      combo={combo}
      progress={matched.size / pairs}
      right={
        <div className="hidden items-center gap-3 text-xs font-semibold tabular-nums text-muted sm:flex">
          <span title="Hamle">{moves} hamle</span>
          <span className="flex items-center gap-1" title="Süre">
            <TimerIcon size={13} /> {formatTime(elapsedMs)}
          </span>
        </div>
      }
    >
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 pb-10 pt-6 sm:px-6">
        <div className="relative mb-5 flex items-center justify-between text-xs text-muted">
          <FloatingPoints items={floats.items} className="top-0" />
          <span>Kelimeyi Türkçe anlamıyla eşleştir.</span>
          <span className="tabular-nums sm:hidden">
            {moves} hamle · {formatTime(elapsedMs)}
          </span>
          {best != null ? (
            <span className="hidden sm:inline">
              Rekor <span className="font-bold tabular-nums text-game-ink">{best.toLocaleString("tr-TR")}</span>
            </span>
          ) : null}
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 sm:gap-3">
          {tiles.map((t, i) => {
            const isMatched = matched.has(t.vocabularyId);
            const isOpen = isMatched || open.includes(t.key);
            const isWrong = wrong.includes(t.key);
            return (
              <div key={t.key} className="perspective animate-deal" style={{ animationDelay: `${i * 35}ms` }}>
                <button
                  type="button"
                  onClick={() => reveal(t.key)}
                  disabled={isMatched}
                  aria-label={isOpen ? t.text : `Kapalı kart ${i + 1}`}
                  className={cn(
                    "relative block aspect-[4/5] w-full rounded-2xl outline-none focus-visible:ring-4 focus-visible:ring-game-b/40 sm:aspect-[5/4]",
                    isWrong && "animate-shake",
                    isMatched && lastMatch === t.vocabularyId && "animate-pop",
                  )}
                >
                  <div
                    className={cn(
                      "relative h-full w-full preserve-3d transition-transform duration-[400ms] [transition-timing-function:cubic-bezier(0.3,1.3,0.5,1)]",
                      isOpen && "rotate-y-180",
                    )}
                  >
                    {/* Kapalı yüz */}
                    <div className="absolute inset-0 flex items-center justify-center overflow-hidden rounded-2xl bg-game-b shadow-[0_4px_0_0_rgb(0_0_0/0.18)] backface-hidden">
                      <div className="absolute inset-2 rounded-xl border-2 border-dashed border-white/25" />
                      <span className="font-serif text-3xl font-semibold text-white/85">?</span>
                    </div>
                    {/* Açık yüz */}
                    <div
                      className={cn(
                        "absolute inset-0 flex flex-col items-center justify-center overflow-hidden rounded-2xl px-2 text-center shadow-[0_4px_0_0_rgb(0_0_0/0.12)] rotate-y-180 backface-hidden",
                        isMatched
                          ? "bg-game-c text-white"
                          : isWrong
                            ? "bg-game-a text-white"
                            : "bg-elevated text-game-ink ring-1 ring-line",
                      )}
                    >
                      <span
                        className={cn(
                          "line-clamp-4 break-words leading-tight",
                          t.kind === "word" ? "font-serif text-[17px] font-semibold sm:text-xl" : "text-[14px] font-bold sm:text-base",
                        )}
                      >
                        {t.text}
                      </span>
                      <span className={cn("mt-1.5 text-[10px] font-semibold uppercase tracking-wider", isMatched || isWrong ? "text-white/70" : "text-faint")}>
                        {t.kind === "word" ? "EN" : "TR"}
                      </span>
                      {isMatched ? <CheckIcon size={14} className="absolute right-2 top-2 text-white/80" /> : null}
                    </div>
                  </div>
                </button>
              </div>
            );
          })}
        </div>
        {error ? <p role="alert" className="mt-4 text-center text-[13px] text-danger">{error}</p> : null}
      </div>
    </GameShell>
  );
}

function formatTime(ms: number) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
