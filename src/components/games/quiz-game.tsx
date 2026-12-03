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
import { BoltIcon, CheckIcon, CloseIcon, FlameIcon, TimerIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { GAME_INFO, quizPoints, quizXp } from "@/lib/gamification";
import { buildQuiz, QUIZ_TIME_MS, quizStars, type GameWord } from "@/lib/games";
import { seededRandom } from "@/lib/learning";

const TILES = [
  { tone: "bg-game-a", label: "A" },
  { tone: "bg-game-b", label: "B" },
  { tone: "bg-game-c", label: "C" },
  { tone: "bg-game-d", label: "D" },
] as const;

type Phase = "intro" | "countdown" | "question" | "reveal" | "done";
type Answer = { questionId: string; chosen: number | null; correct: boolean; points: number; timeMs: number };

/** Hızlı Quiz: 10 soru, soru başına 10 sn, 4 renkli seçenek. Hız ve seri puan getirir. */
export function QuizGame({ words, seed, best }: { words: GameWord[]; seed: string; best: number | null }) {
  const router = useRouter();
  const play = useSfx();
  const floats = useFloatingPoints();
  const questions = useMemo(() => buildQuiz(words, seededRandom(seed)), [words, seed]);

  const [phase, setPhase] = useState<Phase>("intro");
  const [count, setCount] = useState(3);
  const [index, setIndex] = useState(0);
  const [timeLeft, setTimeLeft] = useState(QUIZ_TIME_MS);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [streak, setStreak] = useState(0);
  const [result, setResult] = useState<{ isBest: boolean; previousBest: number | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const questionStart = useRef(0);
  const gameStart = useRef(0);
  const lastTick = useRef(4);
  /** Aynı soruya iki kez cevap yazılmasın (süre bitimi + tıklama yarışı) */
  const answeredIndex = useRef(-1);

  const q = questions[index];
  const current = answers[index];
  const score = answers.reduce((s, a) => s + a.points, 0);
  const correctCount = answers.filter((a) => a.correct).length;
  const bestCombo = useMemo(() => {
    let run = 0;
    let max = 0;
    for (const a of answers) {
      run = a.correct ? run + 1 : 0;
      max = Math.max(max, run);
    }
    return max;
  }, [answers]);

  const start = useCallback(() => {
    setPhase("countdown");
    setCount(3);
    play("tick");
  }, [play]);

  // 3-2-1 geri sayım
  useEffect(() => {
    if (phase !== "countdown") return;
    const t = setTimeout(() => {
      if (count > 1) {
        setCount(count - 1);
        play("tick");
      } else {
        gameStart.current = performance.now();
        questionStart.current = performance.now();
        lastTick.current = 4;
        setTimeLeft(QUIZ_TIME_MS);
        setPhase("question");
      }
    }, 650);
    return () => clearTimeout(t);
  }, [phase, count, play]);

  const submit = useCallback(
    (chosen: number | null) => {
      if (phase !== "question" || !q || answeredIndex.current === index) return;
      answeredIndex.current = index;
      const elapsed = performance.now() - questionStart.current;
      const left = Math.max(0, QUIZ_TIME_MS - elapsed);
      const correct = chosen === q.correctIndex;
      const points = quizPoints(correct, left, QUIZ_TIME_MS, streak);
      setAnswers((list) => [...list, { questionId: q.id, chosen, correct, points, timeMs: Math.round(elapsed) }]);
      setStreak(correct ? streak + 1 : 0);
      setTimeLeft(left);
      setPhase("reveal");
      if (correct) {
        play(streak + 1 >= 3 ? "combo" : "correct");
        floats.push(`+${points}`);
      } else {
        play("wrong");
      }
      void practiceAnswerAction({ vocabularyId: q.vocabularyId, known: correct, game: "quiz", points: quizXp(points) })
        .then((res) => {
          if (!res.ok) setError(res.error);
        })
        .catch(() => setError("Cevap kaydedilemedi (sunucuya ulaşılamadı)."));
    },
    [phase, q, index, streak, play, floats],
  );

  // Süre sayacı
  useEffect(() => {
    if (phase !== "question") return;
    const id = setInterval(() => {
      const left = Math.max(0, QUIZ_TIME_MS - (performance.now() - questionStart.current));
      setTimeLeft(left);
      const sec = Math.ceil(left / 1000);
      if (sec <= 3 && sec < lastTick.current && left > 0) {
        lastTick.current = sec;
        play("tick");
      }
      if (left <= 0) submit(null);
    }, 50);
    return () => clearInterval(id);
  }, [phase, submit, play]);

  const finish = useCallback(
    (final: Answer[]) => {
      setPhase("done");
      const total = questions.length;
      const finalScore = final.reduce((s, a) => s + a.points, 0);
      let run = 0;
      let max = 0;
      for (const a of final) {
        run = a.correct ? run + 1 : 0;
        max = Math.max(max, run);
      }
      void saveGameScoreAction({
        game: "quiz",
        score: finalScore,
        correct: final.filter((a) => a.correct).length,
        total,
        bestCombo: max,
        durationMs: Math.round(performance.now() - gameStart.current),
      })
        .then((res) => {
          if (res.ok) setResult({ isBest: res.isBest, previousBest: res.previousBest });
          else setError(res.error);
        })
        .catch(() => setError("Skor kaydedilemedi."));
    },
    [questions.length],
  );

  const next = useCallback(() => {
    if (phase !== "reveal") return;
    if (index + 1 >= questions.length) {
      finish(answers);
      return;
    }
    setIndex(index + 1);
    questionStart.current = performance.now();
    lastTick.current = 4;
    setTimeLeft(QUIZ_TIME_MS);
    setPhase("question");
  }, [phase, index, questions.length, answers, finish]);

  // Cevaptan sonra kısa süre bekleyip otomatik ilerle
  useEffect(() => {
    if (phase !== "reveal") return;
    const t = setTimeout(next, current?.correct ? 1400 : 2400);
    return () => clearTimeout(t);
  }, [phase, next, current?.correct]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (phase === "intro" && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        start();
      } else if (phase === "question" && ["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault();
        submit(Number(e.key) - 1);
      } else if (phase === "question" && ["a", "b", "c", "d"].includes(e.key.toLowerCase())) {
        e.preventDefault();
        submit("abcd".indexOf(e.key.toLowerCase()));
      } else if (phase === "reveal" && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, start, submit, next]);

  const info = GAME_INFO.quiz;

  if (phase === "intro") {
    return (
      <GameShell title={info.title} subtitle={`${questions.length} soru · soru başına 10 sn`}>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-6 py-12 text-center">
          <div className="grid grid-cols-2 gap-2 animate-deal">
            {TILES.map((t, i) => (
              <div
                key={t.label}
                className={cn("flex h-16 w-16 items-center justify-center rounded-2xl text-2xl font-black text-white shadow-[0_4px_0_0_rgb(0_0_0/0.18)]", t.tone)}
                style={{ rotate: `${(i % 2 ? 1 : -1) * (4 + i)}deg` }}
              >
                {t.label}
              </div>
            ))}
          </div>
          <h1 className="mt-8 text-[32px] font-extrabold tracking-tight text-game-ink">Hazır mısın?</h1>
          <p className="mt-2 text-[15px] text-muted">{info.description}</p>
          <ul className="mt-6 space-y-1.5 text-left text-[13px] text-muted">
            <li className="flex items-center gap-2">
              <BoltIcon size={14} className="text-game-d" /> Doğru cevap 500 puan + hız bonusu (en fazla 400)
            </li>
            <li className="flex items-center gap-2">
              <FlameIcon size={14} className="text-game-a" /> Seri bonusu: art arda her doğru +25
            </li>
            <li className="flex items-center gap-2">
              <TimerIcon size={14} className="text-game-b" /> Klavye: 1–4 veya A–D
            </li>
          </ul>
          {best != null ? (
            <p className="mt-6 text-xs text-muted">
              Rekorun: <span className="font-bold tabular-nums text-game-ink">{best.toLocaleString("tr-TR")}</span>
            </p>
          ) : null}
          <GameButton tone="b" className="mt-8 h-14 min-w-56 text-lg" onClick={start}>
            Başla
          </GameButton>
        </div>
      </GameShell>
    );
  }

  if (phase === "countdown") {
    return (
      <GameShell title={info.title}>
        <div className="flex flex-1 items-center justify-center">
          <div
            key={count}
            className="flex h-40 w-40 items-center justify-center rounded-full bg-game-b text-[88px] font-black text-white shadow-[0_10px_0_0_rgb(0_0_0/0.15)] animate-pop"
          >
            {count}
          </div>
        </div>
      </GameShell>
    );
  }

  if (phase === "done") {
    const stars = quizStars(correctCount, questions.length);
    return (
      <GameShell title={info.title} subtitle="Sonuç">
        <ResultScreen
          title={stars === 3 ? "Muhteşem!" : stars === 2 ? "Çok iyi!" : "Bir tur daha?"}
          message={`${questions.length} sorudan ${correctCount} doğru`}
          score={score}
          stars={stars}
          isBest={result?.isBest}
          previousBest={result && !result.isBest ? result.previousBest : null}
          stats={[
            { label: "Doğru", value: correctCount, tone: "good" },
            { label: "Yanlış", value: questions.length - correctCount, tone: "bad" },
            { label: "En iyi seri", value: bestCombo },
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
        {error ? <p role="alert" className="pb-6 text-center text-[13px] text-danger">{error}</p> : null}
      </GameShell>
    );
  }

  if (!q) return null;
  const revealed = phase === "reveal";
  const frac = timeLeft / QUIZ_TIME_MS;
  const seconds = Math.ceil(timeLeft / 1000);

  return (
    <GameShell
      title={info.title}
      subtitle={`Soru ${index + 1} / ${questions.length}`}
      score={score}
      combo={streak}
      progress={(index + (revealed ? 1 : 0)) / questions.length}
    >
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 pb-6 pt-6 sm:px-6">
        <div className="relative flex flex-col items-center text-center">
          <FloatingPoints items={floats.items} className="top-2" />
          <div className="flex items-center gap-3">
            <span className="rounded-full bg-game-ink/6 px-3 py-1 text-2xs font-semibold uppercase tracking-wider text-muted">
              {q.direction === "en-tr" ? "Türkçesi hangisi?" : "İngilizcesi hangisi?"}
            </span>
          </div>
          <div key={q.id} className="mt-5 w-full rounded-[28px] bg-elevated px-6 py-8 shadow-[0_14px_30px_-16px_rgb(40_20_120/0.3)] ring-1 ring-line animate-rise-in sm:py-10">
            <h2
              className={cn(
                "break-words font-semibold leading-tight tracking-tight text-game-ink",
                q.direction === "en-tr" ? "font-serif text-[40px] sm:text-[48px]" : "text-[30px] sm:text-[36px]",
              )}
            >
              {q.prompt}
            </h2>
          </div>

          {/* Süre */}
          <div className="mt-5 flex w-full items-center gap-3">
            <div
              className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-black tabular-nums text-white transition-colors",
                seconds <= 3 && !revealed ? "bg-game-a animate-pop" : "bg-game-b",
              )}
              key={revealed ? "r" : seconds}
            >
              {revealed ? (current?.correct ? <CheckIcon size={18} /> : <CloseIcon size={18} />) : seconds}
            </div>
            <div className="h-3 flex-1 overflow-hidden rounded-full bg-game-ink/8">
              <div
                className={cn("h-full rounded-full", frac > 0.5 ? "bg-game-c" : frac > 0.25 ? "bg-game-d" : "bg-game-a")}
                style={{ width: `${frac * 100}%` }}
              />
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {q.options.map((opt, i) => {
            const isCorrect = i === q.correctIndex;
            const isChosen = current?.chosen === i;
            return (
              <div key={`${q.id}:${i}`} className="flex animate-deal" style={{ animationDelay: `${i * 60}ms` }}>
              <button
                type="button"
                disabled={revealed}
                onClick={() => submit(i)}
                className={cn(
                  "group relative flex min-h-[72px] w-full items-center gap-4 rounded-2xl px-5 py-4 text-left text-white sm:min-h-[128px]",
                  "shadow-[0_5px_0_0_rgb(0_0_0/0.2)] transition-[transform,opacity,box-shadow,filter] duration-150",
                  "hover:-translate-y-0.5 hover:brightness-105 active:translate-y-[3px] active:shadow-[0_2px_0_0_rgb(0_0_0/0.2)]",
                  "focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-game-ink/30",
                  TILES[i].tone,
                  revealed && !isCorrect && "opacity-35 saturate-50",
                  revealed && isCorrect && "ring-4 ring-white/80 animate-pop",
                  revealed && isChosen && !isCorrect && "animate-shake opacity-60",
                )}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/20 text-base font-black">
                  {revealed && isCorrect ? <CheckIcon size={18} /> : revealed && isChosen ? <CloseIcon size={18} /> : TILES[i].label}
                </span>
                <span
                  className={cn(
                    "min-w-0 flex-1 break-words text-[17px] font-bold leading-snug sm:text-lg",
                    q.direction === "tr-en" && "font-serif text-[19px] sm:text-xl",
                  )}
                >
                  {opt}
                </span>
                <span className="hidden text-2xs font-semibold text-white/60 sm:block">{i + 1}</span>
              </button>
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex h-12 items-center justify-center" aria-live="polite">
          {revealed && current ? (
            <div className="flex items-center gap-3 animate-rise-in">
              <span className={cn("text-[15px] font-bold", current.correct ? "text-game-c" : "text-game-a")}>
                {current.correct
                  ? streak >= 3
                    ? `Doğru! ${streak} seri 🔥`
                    : "Doğru!"
                  : current.chosen === null
                    ? "Süre doldu!"
                    : "Yanlış!"}
              </span>
              <GameButton tone="plain" className="h-10 px-4 text-[13px]" onClick={next}>
                {index + 1 >= questions.length ? "Sonucu gör" : "Sonraki"} ↵
              </GameButton>
            </div>
          ) : null}
        </div>
        {error ? <p role="alert" className="text-center text-[13px] text-danger">{error}</p> : null}
      </div>
    </GameShell>
  );
}
