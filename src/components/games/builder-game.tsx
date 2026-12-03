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
import { isCorrectOrder, normalizeAnswer, sentenceWords } from "@/lib/write-games";

export type BuilderCard = { vocabularyId: string; word: string; sentence: string; translation: string };

export const BUILDER_ROUND = 8;

type Tile = { id: number; text: string };

/**
 * Cümle Kur: Türkçe çeviri gösterilir; karışık İngilizce kelime kartları doğru sıraya dizilir.
 * Kartlara tıklanarak ya da "Yazarak" modunda cümle klavyeyle yazılarak oynanır.
 */
export function BuilderGame({ cards, seed }: { cards: BuilderCard[]; seed: string }) {
  const router = useRouter();
  const play = useSfx();
  const floats = useFloatingPoints();
  const round = useMemo(() => {
    const random = seededRandom(seed);
    const byId = new Map(cards.map((c) => [c.vocabularyId, c]));
    return shuffleIds(
      cards.map((c) => c.vocabularyId),
      random,
    )
      .slice(0, BUILDER_ROUND)
      .map((id) => {
        const c = byId.get(id)!;
        const words = sentenceWords(c.sentence)!;
        const order = shuffleIds(
          words.map((_, i) => String(i)),
          random,
        );
        // Karışık sıra doğru cümleyle aynı çıkarsa iki kartı yer değiştir
        if (order.every((v, i) => Number(v) === i) && order.length > 1) [order[0], order[1]] = [order[1], order[0]];
        return { ...c, words, tiles: order.map((i) => ({ id: Number(i), text: words[Number(i)] })) as Tile[] };
      });
  }, [cards, seed]);

  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<Tile[]>([]);
  const [mode, setMode] = useState<"tiles" | "type">("tiles");
  const [typed, setTyped] = useState("");
  const [state, setState] = useState<"building" | "correct" | "wrong">("building");
  const [stats, setStats] = useState({ score: 0, correct: 0, combo: 0, bestCombo: 0 });
  const [finished, setFinished] = useState(false);
  const [result, setResult] = useState<{ isBest: boolean; previousBest: number | null } | null>(null);
  const [shake, setShake] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const startedAt = useRef(0);

  const c = round[index];
  const remaining = c ? c.tiles.filter((t) => !picked.some((p) => p.id === t.id)) : [];

  useEffect(() => {
    if (mode === "type" && state === "building") inputRef.current?.focus();
  }, [mode, state, index]);

  const check = () => {
    if (!c || state !== "building") return;
    if (!startedAt.current) startedAt.current = performance.now();
    const built = mode === "tiles" ? picked.map((p) => p.text) : normalizeAnswer(typed).split(/[^\p{L}'’-]+/u).filter(Boolean);
    if (built.length === 0) return;
    const ok = isCorrectOrder(built, c.words);
    const points = ok ? (mode === "type" ? XP.maxPerAnswer : XP.builderCorrect) : 0;
    void practiceAnswerAction({ vocabularyId: c.vocabularyId, known: ok, game: "builder", points }).catch(() => {});
    if (ok) {
      const combo = stats.combo + 1;
      setStats((s) => ({ score: s.score + points, correct: s.correct + 1, combo, bestCombo: Math.max(s.bestCombo, combo) }));
      play(combo >= 3 ? "combo" : "correct");
      floats.push(`+${points}`);
      void import("@/lib/speech").then((m) => m.speak(c.sentence));
      setState("correct");
    } else {
      setStats((s) => ({ ...s, combo: 0 }));
      play("wrong");
      setShake((n) => n + 1);
      setState("wrong");
    }
  };

  const next = () => {
    if (index + 1 >= round.length) {
      setFinished(true);
      void saveGameScoreAction({
        game: "builder",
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
    setPicked([]);
    setTyped("");
    setState("building");
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && state !== "building") {
        e.preventDefault();
        next();
      } else if (e.key === "Enter" && mode === "tiles" && remaining.length === 0) {
        e.preventDefault();
        check();
      } else if (e.key === "Backspace" && mode === "tiles" && state === "building" && picked.length > 0) {
        setPicked((p) => p.slice(0, -1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const info = GAME_INFO.builder;

  if (finished) {
    const ratio = stats.correct / round.length;
    return (
      <GameShell title={info.title} subtitle="Sonuç">
        <ResultScreen
          title={ratio >= 0.9 ? "Çevirmen gibisin!" : ratio >= 0.6 ? "Çok iyi!" : "Bir tur daha?"}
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

  return (
    <GameShell
      title={info.title}
      subtitle={`Cümle ${index + 1} / ${round.length}`}
      score={stats.score}
      combo={stats.combo}
      progress={(index + (state !== "building" ? 1 : 0)) / round.length}
      right={
        <div className="hidden rounded-xl bg-subtle p-0.5 text-xs font-bold sm:flex">
          {(["tiles", "type"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={cn("rounded-lg px-2.5 py-1", mode === m ? "bg-elevated text-game-ink shadow-xs" : "text-muted")}
            >
              {m === "tiles" ? "Kartlar" : "Yazarak"}
            </button>
          ))}
        </div>
      }
    >
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center px-5 pb-10 pt-[5vh]">
        <div className="relative w-full text-center">
          <FloatingPoints items={floats.items} className="top-0" />
          <div className="text-2xs font-bold uppercase tracking-wider text-muted">Bu cümleyi İngilizce kur</div>
          <p key={c.vocabularyId} className="mt-3 text-[24px] font-bold leading-snug text-game-ink animate-rise-in sm:text-[28px]">
            {c.translation}
          </p>
        </div>

        {/* Kurulan cümle */}
        <div
          key={shake}
          className={cn(
            "mt-8 flex min-h-[72px] w-full flex-wrap items-center gap-2 rounded-2xl border-2 border-dashed p-3",
            state === "correct" ? "border-game-c bg-game-c/8" : state === "wrong" ? "animate-shake border-game-a bg-game-a/8" : "border-line-strong",
          )}
        >
          {mode === "tiles" ? (
            picked.length === 0 ? (
              <span className="px-2 text-[13px] text-faint">Kelimelere sırayla dokun…</span>
            ) : (
              picked.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  disabled={state !== "building"}
                  onClick={() => setPicked((p) => p.filter((x) => x.id !== t.id))}
                  className="rounded-xl bg-elevated px-3 py-2 font-serif text-[18px] font-semibold text-game-ink shadow-[0_3px_0_0_rgb(0_0_0/0.1)] ring-1 ring-line animate-pop"
                >
                  {t.text}
                </button>
              ))
            )
          ) : (
            <input
              ref={inputRef}
              value={typed}
              disabled={state !== "building"}
              onChange={(e) => setTyped(e.target.value.slice(0, 300))}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.stopPropagation();
                  if (state === "building") check();
                }
              }}
              autoComplete="off"
              spellCheck={false}
              aria-label="İngilizce cümleyi yaz"
              placeholder="İngilizce cümleyi yaz ve Enter'a bas"
              className="h-12 w-full bg-transparent px-2 font-serif text-[19px] text-game-ink outline-none placeholder:font-sans placeholder:text-sm placeholder:text-faint"
            />
          )}
        </div>

        {state === "building" ? (
          <>
            {mode === "tiles" ? (
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {remaining.map((t, i) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setPicked((p) => [...p, t])}
                    style={{ animationDelay: `${i * 30}ms` }}
                    className="rounded-xl bg-game-b px-3.5 py-2.5 font-serif text-[18px] font-semibold text-white shadow-[0_4px_0_0_rgb(0_0_0/0.2)] transition-transform animate-deal hover:-translate-y-0.5 active:translate-y-0.5"
                  >
                    {t.text}
                  </button>
                ))}
              </div>
            ) : null}
            <div className="mt-6 flex gap-2">
              {mode === "tiles" ? (
                <GameButton tone="plain" onClick={() => setPicked([])} disabled={picked.length === 0} className="h-11 px-4 text-[13px]">
                  Temizle
                </GameButton>
              ) : null}
              <GameButton
                tone="b"
                onClick={check}
                disabled={mode === "tiles" ? remaining.length > 0 : !typed.trim()}
                className="h-11 min-w-40 text-[13px]"
              >
                Kontrol et
              </GameButton>
            </div>
            <p className="mt-3 text-2xs text-faint">
              {mode === "tiles" ? "Yanlış karta dokunursan geri alır · Backspace son kartı geri alır" : "Yazarak modunda doğru cevap 25 XP"}
            </p>
          </>
        ) : (
          <div className="mt-6 flex flex-col items-center gap-3 text-center animate-rise-in">
            <div className={cn("text-[15px] font-bold", state === "correct" ? "text-game-c" : "text-game-a")}>
              {state === "correct" ? "Harika, doğru!" : "Doğru cümle:"}
            </div>
            <div className="flex items-center gap-2">
              <p className="font-serif text-[19px] text-game-ink">{c.sentence}</p>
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
