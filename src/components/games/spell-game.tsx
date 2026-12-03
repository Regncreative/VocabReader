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
import { GAME_INFO } from "@/lib/gamification";
import { seededRandom } from "@/lib/learning";
import { shuffleIds } from "@/lib/practice-deck";
import { hintMask, isCorrectAnswer, letterFeedback, spellPoints, WRITE_ROUND } from "@/lib/write-games";

export type SpellWord = { id: string; word: string; meaning: string; partOfSpeech: string | null; cefr: string | null };

type Phase = "typing" | "retry" | "done-correct" | "done-wrong";

/**
 * Yaz Bakalım: Türkçe anlam gösterilir, İngilizce kelime klavyeyle yazılır.
 * Harf kutuları kelime uzunluğunu gösterir; ipucu bir sonraki harfi açar (puan düşer).
 * İlk yanlışta harf geri bildirimi (yeşil/sarı/gri) ile ikinci deneme; o da yanlışsa cevap gösterilir.
 */
export function SpellGame({ words, seed }: { words: SpellWord[]; seed: string }) {
  const router = useRouter();
  const play = useSfx();
  const floats = useFloatingPoints();
  const round = useMemo(() => {
    const ids = shuffleIds(
      words.map((w) => w.id),
      seededRandom(seed),
    ).slice(0, WRITE_ROUND);
    const byId = new Map(words.map((w) => [w.id, w]));
    return ids.map((id) => byId.get(id)!);
  }, [words, seed]);

  const [index, setIndex] = useState(0);
  const [value, setValue] = useState("");
  const [hints, setHints] = useState(0);
  const [phase, setPhase] = useState<Phase>("typing");
  const [firstGuess, setFirstGuess] = useState<string | null>(null);
  const [stats, setStats] = useState({ score: 0, correct: 0, combo: 0, bestCombo: 0 });
  const [finished, setFinished] = useState(false);
  const [result, setResult] = useState<{ isBest: boolean; previousBest: number | null } | null>(null);
  const [shake, setShake] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const startedAt = useRef(0);

  const w = round[index];
  const answered = phase === "done-correct" || phase === "done-wrong";

  useEffect(() => {
    if (!answered) inputRef.current?.focus();
  }, [index, answered, phase]);

  const record = (known: boolean, points: number) => {
    void practiceAnswerAction({ vocabularyId: w.id, known, game: "spell", points }).catch(() => {});
  };

  const submit = () => {
    if (!w || answered || !value.trim()) return;
    if (!startedAt.current) startedAt.current = performance.now();
    if (isCorrectAnswer(value, w.word)) {
      const points = spellPoints(hints, phase === "retry" ? 2 : 1);
      const combo = stats.combo + 1;
      setStats((s) => ({ score: s.score + points, correct: s.correct + 1, combo, bestCombo: Math.max(s.bestCombo, combo) }));
      setPhase("done-correct");
      play(combo >= 3 ? "combo" : "correct");
      floats.push(`+${points}`);
      record(true, points);
      void import("@/lib/speech").then((m) => m.speak(w.word));
    } else if (phase === "typing") {
      setFirstGuess(value);
      setPhase("retry");
      setValue("");
      setShake((n) => n + 1);
      play("wrong");
    } else {
      setStats((s) => ({ ...s, combo: 0 }));
      setPhase("done-wrong");
      play("wrong");
      record(false, 0);
    }
  };

  const next = () => {
    if (index + 1 >= round.length) {
      setFinished(true);
      void saveGameScoreAction({
        game: "spell",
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
    setHints(0);
    setPhase("typing");
    setFirstGuess(null);
  };

  useEffect(() => {
    if (!answered) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const info = GAME_INFO.spell;

  if (finished) {
    const ratio = stats.correct / round.length;
    return (
      <GameShell title={info.title} subtitle="Sonuç">
        <ResultScreen
          title={ratio >= 0.9 ? "Yazım ustası!" : ratio >= 0.6 ? "Çok iyi!" : "Pratik yaptıkça gelişir!"}
          message={`${round.length} kelimeden ${stats.correct} doğru`}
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

  if (!w) return null;
  const mask = hintMask(w.word, hints);
  const feedback = firstGuess ? letterFeedback(firstGuess, w.word) : null;

  return (
    <GameShell
      title={info.title}
      subtitle={`Kelime ${index + 1} / ${round.length}`}
      score={stats.score}
      combo={stats.combo}
      progress={(index + (answered ? 1 : 0)) / round.length}
    >
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center px-5 pb-10 pt-[6vh] text-center">
        <div className="relative w-full">
          <FloatingPoints items={floats.items} className="top-0" />
          <div className="flex items-center justify-center gap-2 text-2xs font-bold tracking-wide text-muted">
            {w.cefr ? <span className="rounded-md bg-game-b/12 px-1.5 py-0.5 text-game-b">{w.cefr.toUpperCase()}</span> : null}
            {w.partOfSpeech ? <span>{w.partOfSpeech}</span> : null}
          </div>
          <h2 key={w.id} className="mt-3 text-[34px] font-extrabold leading-tight text-game-ink animate-rise-in sm:text-[40px]">
            {w.meaning}
          </h2>
          <p className="mt-1 text-[13px] text-muted">İngilizcesini yaz</p>
        </div>

        {/* Harf kutuları */}
        <div lang="en" key={`${w.id}:${shake}`} className={cn("mt-8 flex flex-wrap justify-center gap-1.5", shake > 0 && phase === "retry" && "animate-shake")}>
          {mask.map((ch, i) => {
            const typed = value[i];
            const show = answered ? w.word[i] : typed ?? (ch !== "_" ? ch : "");
            const isSpace = /\s/.test(w.word[i] ?? "");
            return (
              <span
                key={i}
                className={cn(
                  "flex h-12 w-10 items-center justify-center rounded-xl font-mono text-[22px] font-bold uppercase transition-colors sm:h-14 sm:w-11",
                  isSpace
                    ? "w-4 bg-transparent"
                    : phase === "done-correct"
                      ? "bg-game-c text-white"
                      : phase === "done-wrong"
                        ? "bg-game-a/15 text-game-a ring-2 ring-game-a/40"
                        : typed
                          ? "bg-elevated text-game-ink ring-2 ring-game-b"
                          : ch !== "_"
                            ? "bg-game-d/20 text-status-learning ring-1 ring-game-d/40"
                            : "bg-elevated text-faint ring-1 ring-line",
                )}
              >
                {isSpace ? "" : show}
              </span>
            );
          })}
        </div>

        {feedback && phase === "retry" ? (
          <div className="mt-4">
            <div className="text-2xs font-semibold text-muted">İlk denemen</div>
            <div lang="en" className="mt-1 flex justify-center gap-1">
              {[...firstGuess!].map((ch, i) => (
                <span
                  key={i}
                  className={cn(
                    "flex h-7 w-6 items-center justify-center rounded-md font-mono text-sm font-bold uppercase text-white",
                    feedback[i] === "hit" ? "bg-game-c" : feedback[i] === "near" ? "bg-game-d" : "bg-fg/30",
                  )}
                >
                  {ch}
                </span>
              ))}
            </div>
            <div className="mt-1 text-2xs text-faint">yeşil: doğru yerde · sarı: kelimede var · gri: yok</div>
          </div>
        ) : null}

        {answered ? (
          <div className="mt-8 flex flex-col items-center gap-3 animate-rise-in">
            <div className="flex items-center gap-3">
              <span className="font-serif text-[30px] font-semibold text-game-ink">{w.word}</span>
              <SpeakButton text={w.word} />
            </div>
            <p className={cn("text-[15px] font-bold", phase === "done-correct" ? "text-game-c" : "text-game-a")}>
              {phase === "done-correct" ? "Doğru!" : "Doğrusu bu — Forgettable listesine eklendi"}
            </p>
            <GameButton tone="b" onClick={next} className="min-w-48">
              {index + 1 >= round.length ? "Sonucu gör" : "Sonraki"} <Kbd className="bg-white/20 text-white">Enter</Kbd>
            </GameButton>
          </div>
        ) : (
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
              onChange={(e) => setValue(e.target.value.slice(0, w.word.length + 4))}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              aria-label="İngilizce kelimeyi yaz"
              placeholder={phase === "retry" ? "Bir daha dene…" : "Yaz ve Enter'a bas"}
              className="h-14 w-full rounded-2xl bg-elevated px-5 text-center font-mono text-xl font-bold text-game-ink shadow-card outline-none ring-2 ring-line transition-shadow placeholder:font-sans placeholder:text-sm placeholder:font-medium placeholder:text-faint focus:ring-game-b"
            />
            <div className="mt-4 flex items-center justify-center gap-2">
              <GameButton
                tone="plain"
                className="h-11 px-4 text-[13px]"
                onClick={() => {
                  const n = Math.min(hints + 1, Math.max(0, w.word.length - 1));
                  setHints(n);
                  // Açılan harfleri yazı alanına da koy
                  const prefix = w.word.slice(0, n);
                  if (!value.toLowerCase().startsWith(prefix.toLowerCase())) setValue(prefix);
                  inputRef.current?.focus();
                }}
                disabled={hints >= w.word.replace(/[^\p{L}]/gu, "").length - 1}
              >
                💡 İpucu ({Math.max(3, 15 - (hints + 1) * 4)} XP)
              </GameButton>
              <GameButton tone="b" type="submit" className="h-11 px-6 text-[13px]" disabled={!value.trim()}>
                Kontrol et
              </GameButton>
            </div>
            <p className="mt-3 text-2xs text-faint">
              {phase === "retry" ? "Son deneme hakkın." : "İki deneme hakkın var. Harf kutuları kelimenin uzunluğunu gösterir."}
            </p>
          </form>
        )}
      </div>
    </GameShell>
  );
}
