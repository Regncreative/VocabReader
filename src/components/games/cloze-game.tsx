"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { practiceAnswerAction, saveGameScoreAction } from "@/app/learning/actions";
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
import { Kbd } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { GAME_INFO, XP } from "@/lib/gamification";
import { seededRandom } from "@/lib/learning";
import { shuffleIds } from "@/lib/practice-deck";
import { isCorrectAnswer, makeCloze, WRITE_ROUND } from "@/lib/write-games";

export type ClozeCard = { vocabularyId: string; word: string; normalizedWord: string; meaning: string | null; sentence: string };

/**
 * Boşluk Doldur: gerçek bir cümlede kelimenin yeri boş bırakılır; kullanıcı yazar.
 * Cümledeki çekimli biçim (ör. "abandoned") ya da kelimenin kendisi ("abandon") kabul edilir.
 */
export function ClozeGame({ cards, seed }: { cards: ClozeCard[]; seed: string }) {
  const router = useRouter();
  const play = useSfx();
  const floats = useFloatingPoints();
  const round = useMemo(() => {
    const byId = new Map(cards.map((c) => [c.vocabularyId, c]));
    return shuffleIds(
      cards.map((c) => c.vocabularyId),
      seededRandom(seed),
    )
      .slice(0, WRITE_ROUND)
      .map((id) => {
        const c = byId.get(id)!;
        return { ...c, cloze: makeCloze(c.sentence, c.normalizedWord)! };
      });
  }, [cards, seed]);

  const [index, setIndex] = useState(0);
  const [value, setValue] = useState("");
  const [showMeaning, setShowMeaning] = useState(false);
  const [state, setState] = useState<"typing" | "correct" | "wrong">("typing");
  const [stats, setStats] = useState({ score: 0, correct: 0, combo: 0, bestCombo: 0 });
  const [finished, setFinished] = useState(false);
  const [result, setResult] = useState<{ isBest: boolean; previousBest: number | null } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const startedAt = useRef(0);

  const c = round[index];

  useEffect(() => {
    if (state === "typing") inputRef.current?.focus();
  }, [index, state]);

  const submit = () => {
    if (!c || state !== "typing" || !value.trim()) return;
    if (!startedAt.current) startedAt.current = performance.now();
    const ok = isCorrectAnswer(value, c.cloze.answer, c.word);
    const points = ok ? (showMeaning ? 10 : XP.writeCorrect) : 0;
    void practiceAnswerAction({ vocabularyId: c.vocabularyId, known: ok, game: "cloze", points }).catch(() => {});
    if (ok) {
      const combo = stats.combo + 1;
      setStats((s) => ({ score: s.score + points, correct: s.correct + 1, combo, bestCombo: Math.max(s.bestCombo, combo) }));
      play(combo >= 3 ? "combo" : "correct");
      floats.push(`+${points}`);
    } else {
      setStats((s) => ({ ...s, combo: 0 }));
      play("wrong");
    }
    setState(ok ? "correct" : "wrong");
  };

  const next = () => {
    if (index + 1 >= round.length) {
      setFinished(true);
      void saveGameScoreAction({
        game: "cloze",
        score: stats.score,
        correct: stats.correct,
        total: round.length,
        bestCombo: stats.bestCombo,
        durationMs: Math.round(performance.now() - (startedAt.current || performance.now())),
      })
        .then((res) => res.ok && setResult({ isBest: res.isBest, previousBest: res.previousBest }))
        .catch(() => {});
      return;
    }
    setIndex(index + 1);
    setValue("");
    setShowMeaning(false);
    setState("typing");
  };

  useEffect(() => {
    if (state === "typing") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const info = GAME_INFO.cloze;

  if (finished) {
    const ratio = stats.correct / round.length;
    return (
      <GameShell title={info.title} subtitle="Sonuç">
        <ResultScreen
          title={ratio >= 0.9 ? "Cümle dedektifi!" : ratio >= 0.6 ? "Çok iyi!" : "Bir tur daha?"}
          message={`${round.length} cümleden ${stats.correct} doğru`}
          score={stats.score}
          scoreLabel="XP"
          stars={ratio >= 0.9 ? 3 : ratio >= 0.6 ? 2 : ratio > 0 ? 1 : 0}
          isBest={result?.isBest}
          previousBest={result && !result.isBest ? result.previousBest : null}
          stats={[
            { label: "Doğru", value: stats.correct, tone: "good" },
            { label: "Yanlış", value: round.length - stats.correct, tone: "bad" },
            { label: "En iyi seri", value: stats.bestCombo },
          ]}
          actions={
            <>
              <GameButton tone="b" onClick={() => router.refresh()}>
                Tekrar oyna
              </GameButton>
              <GameLinkButton href="/learning" tone="plain">
                Oyunlara dön
              </GameLinkButton>
            </>
          }
        />
      </GameShell>
    );
  }

  if (!c) return null;
  const blankWidth = `${Math.max(4, c.cloze.answer.length + 1)}ch`;

  return (
    <GameShell
      title={info.title}
      subtitle={`Cümle ${index + 1} / ${round.length}`}
      score={stats.score}
      combo={stats.combo}
      progress={(index + (state !== "typing" ? 1 : 0)) / round.length}
    >
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center px-5 pb-10 pt-[6vh]">
        <div className="relative w-full">
          <FloatingPoints items={floats.items} className="top-0" />
          <div
            key={c.vocabularyId}
            className="rounded-[28px] bg-elevated px-6 py-8 text-center shadow-[0_14px_30px_-16px_rgb(40_20_120/0.3)] ring-1 ring-line animate-rise-in sm:px-10"
          >
            <p className="font-serif text-[24px] leading-[1.6] text-game-ink sm:text-[28px]">
              {c.cloze.before}
              <span
                className={cn(
                  "mx-1 inline-block rounded-lg px-2 align-baseline font-sans text-[0.85em] font-bold",
                  state === "correct"
                    ? "bg-game-c text-white"
                    : state === "wrong"
                      ? "bg-game-a text-white"
                      : "border-b-4 border-game-b bg-game-b/10 text-game-b",
                )}
                style={{ minWidth: blankWidth }}
              >
                {state === "typing" ? value || " " : c.cloze.answer}
              </span>
              {c.cloze.after}
            </p>
          </div>
          <div className="mt-3 flex items-center justify-center gap-2 text-[13px]">
            {showMeaning || state !== "typing" ? (
              <span className="rounded-full bg-game-d/15 px-3 py-1 font-semibold text-status-learning">
                İpucu: {c.meaning ?? "anlam yok"}
              </span>
            ) : (
              <button type="button" onClick={() => setShowMeaning(true)} className="font-semibold text-game-b hover:underline">
                💡 Türkçesini göster (10 XP)
              </button>
            )}
            <span className="text-faint">· {c.cloze.answer.length} harf</span>
          </div>
        </div>

        {state === "typing" ? (
          <form
            className="mt-8 w-full max-w-sm"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <input
              ref={inputRef}
              value={value}
              onChange={(e) => setValue(e.target.value.slice(0, 40))}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              aria-label="Boşluğa gelecek kelime"
              placeholder="Eksik kelimeyi yaz, Enter'a bas"
              className="h-14 w-full rounded-2xl bg-elevated px-5 text-center font-mono text-xl font-bold text-game-ink shadow-card outline-none ring-2 ring-line placeholder:font-sans placeholder:text-sm placeholder:font-medium placeholder:text-faint focus:ring-game-b"
            />
            <div className="mt-4 flex justify-center">
              <GameButton tone="b" type="submit" disabled={!value.trim()} className="min-w-44">
                Kontrol et
              </GameButton>
            </div>
          </form>
        ) : (
          <div className="mt-8 flex flex-col items-center gap-3 animate-rise-in">
            <div className="flex items-center gap-2">
              <span className={cn("text-[15px] font-bold", state === "correct" ? "text-game-c" : "text-game-a")}>
                {state === "correct" ? "Doğru!" : `Doğrusu: ${c.cloze.answer}`}
              </span>
              <SpeakButton text={c.sentence} label="Cümleyi dinle" />
            </div>
            <GameButton tone="b" onClick={next} className="min-w-48">
              {index + 1 >= round.length ? "Sonucu gör" : "Sonraki"} <Kbd className="bg-white/20 text-white">Enter</Kbd>
            </GameButton>
          </div>
        )}
      </div>
    </GameShell>
  );
}
