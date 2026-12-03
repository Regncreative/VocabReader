"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { markLearnedAction, reviewAction } from "@/app/learning/actions";
import { HighlightedSentence } from "@/components/reader/highlighted-sentence";
import { FocusMode } from "@/components/layout/focus-mode";
import { Button, ButtonLink, buttonClasses, Kbd } from "@/components/ui/button";
import { CheckIcon, CloseIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { buildChoices, formatInterval, MODE_LABELS, seededRandom, type LearningMode } from "@/lib/learning";
import { isPartOfSpeech, PART_OF_SPEECH_LABELS } from "@/lib/vocabulary";
import type { SessionCard } from "@/server/queries/learning";

/**
 * Çalışma oturumu (PDF okuyucu ve kelime yöneticisinden bağımsız).
 *
 * - Her kartın İLK cevabı sunucuya kaydedilir (SM-2 + ReviewLog). Oturum yarıda bırakılsa da
 *   verilen cevaplar kaybolmaz.
 * - Bilinemeyen kart oturumun sonuna bir kez daha eklenir (pekiştirme); bu ikinci deneme SM-2'yi
 *   tekrar etkilemez.
 * - Test modlarında seçenek havuzu yetersizse o kart flashcard olarak sorulur.
 */

type QueueItem = { card: SessionCard; retry: boolean };
type Outcome = { correct: boolean; interval: number | null };
type Phase = "question" | "answered";

export function ReviewSession({ mode, cards, pool }: { mode: LearningMode; cards: SessionCard[]; pool: string[] }) {
  const [queue, setQueue] = useState<QueueItem[]>(() => cards.map((card) => ({ card, retry: false })));
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>("question");
  const [revealed, setRevealed] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, boolean>>({});
  const [learnedIds, setLearnedIds] = useState<string[]>([]);

  const current = queue[index] as QueueItem | undefined;
  const done = !current;

  // Seçenekler kart başına deterministik üretilir: sunucu ve istemci aynı sırayı görür
  const choices = useMemo(() => {
    if (!current || mode === "flashcard") return null;
    const answer = mode === "en-tr" ? current.card.meaning : current.card.word;
    return answer ? buildChoices(answer, pool, undefined, seededRandom(`${current.card.id}:${current.retry}`)) : null;
  }, [current, mode, pool]);
  const correctAnswer = current ? (mode === "en-tr" ? current.card.meaning : current.card.word) : null;
  const asFlashcard = mode === "flashcard" || !choices;

  const submit = useCallback(
    async (correct: boolean) => {
      if (!current || saving) return;
      setError(null);
      if (current.retry) {
        setOutcome({ correct, interval: null });
        setPhase("answered");
        return;
      }
      setSaving(true);
      const res = await reviewAction({ vocabularyId: current.card.id, mode, correct }).catch(() => ({
        ok: false as const,
        error: "Sunucuya ulaşılamadı.",
      }));
      setSaving(false);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setResults((r) => ({ ...r, [current.card.id]: correct }));
      setOutcome({ correct, interval: res.interval });
      setPhase("answered");
      if (!correct) setQueue((q) => [...q, { card: current.card, retry: true }]);
    },
    [current, mode, saving],
  );

  const next = useCallback(() => {
    setIndex((i) => i + 1);
    setPhase("question");
    setRevealed(false);
    setPicked(null);
    setOutcome(null);
    setError(null);
  }, []);

  const pick = useCallback(
    (option: string) => {
      if (phase !== "question" || saving || !correctAnswer) return;
      setPicked(option);
      void submit(option === correctAnswer);
    },
    [phase, saving, correctAnswer, submit],
  );

  const markLearned = useCallback(async () => {
    if (!current || saving) return;
    setSaving(true);
    const res = await markLearnedAction(current.card.id).catch(() => ({ ok: false as const, error: "Sunucuya ulaşılamadı." }));
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    const id = current.card.id;
    setLearnedIds((l) => [...l, id]);
    // Bu kelimenin oturumdaki sonraki tekrarlarını da çıkar
    setQueue((q) => q.filter((item, i) => i <= index || item.card.id !== id));
    next();
  }, [current, saving, index, next]);

  // Klavye: Boşluk = çevir / devam · 1–2 = Bilemedim / Bildim · 1–4 = seçenek · Enter = devam
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (done || e.ctrlKey || e.metaKey || e.altKey) return;
      if (phase === "answered" && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        next();
        return;
      }
      if (phase !== "question") return;
      if (asFlashcard) {
        if (!revealed && (e.key === " " || e.key === "Enter")) {
          e.preventDefault();
          setRevealed(true);
        } else if (revealed && e.key === "1") void submit(false);
        else if (revealed && e.key === "2") void submit(true);
      } else if (choices) {
        const n = Number(e.key);
        if (n >= 1 && n <= choices.length) pick(choices[n - 1]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [done, phase, asFlashcard, revealed, choices, submit, pick, next]);

  if (done) {
    return (
      <>
        <FocusMode />
        <SessionSummary mode={mode} results={results} learnedCount={learnedIds.length} />
      </>
    );
  }

  const { card } = current;
  const firstPassTotal = cards.length;
  const progress = Math.min(index, queue.length) / queue.length;

  return (
    <div className="flex min-h-full flex-col">
      <FocusMode />
      {/* Üst çubuk: çıkış, ilerleme, sayaç */}
      <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-4 bg-canvas/90 px-5 backdrop-blur">
        <Link
          href="/learning"
          aria-label="Oturumu bitir"
          title="Oturumu bitir — verilen cevaplar kaydedildi"
          className={buttonClasses("ghost", "icon-sm")}
        >
          <CloseIcon size={15} />
        </Link>
        <div
          className="h-1 flex-1 overflow-hidden rounded-full bg-hover"
          role="progressbar"
          aria-valuenow={index}
          aria-valuemax={queue.length}
          aria-label="Oturum ilerlemesi"
        >
          <div className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out" style={{ width: `${progress * 100}%` }} />
        </div>
        <span className="w-14 text-right text-xs tabular-nums text-muted">
          {Math.min(index + 1, queue.length)} / {queue.length}
        </span>
      </header>

      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col px-6 pb-16 pt-[8vh]">
        <p className="text-center text-xs text-faint">
          {MODE_LABELS[mode].title}
          {current.retry ? " · pekiştirme, kayda geçmez" : card.isNew ? " · yeni kelime" : ` · ${firstPassTotal} kelimelik oturum`}
        </p>

        <section key={`${card.id}:${current.retry}`} className="mt-6 flex flex-col items-center text-center animate-rise-in" aria-live="polite">
          {/* Soru */}
          {mode === "tr-en" && !asFlashcard ? (
            <>
              <p className="text-xs font-medium text-faint">Türkçe anlamı</p>
              <h2 className="mt-2 text-[30px] font-semibold leading-9 tracking-tight text-fg">{card.meaning}</h2>
            </>
          ) : (
            <>
              <h2 className="break-words font-serif text-[46px] font-semibold leading-[1.1] tracking-tight text-fg">{card.word}</h2>
              {card.partOfSpeech ? (
                <p className="mt-2 text-xs text-faint">
                  {isPartOfSpeech(card.partOfSpeech) ? PART_OF_SPEECH_LABELS[card.partOfSpeech] : card.partOfSpeech}
                </p>
              ) : null}
            </>
          )}

          {/* Cevap alanı */}
          {asFlashcard ? (
            revealed || phase === "answered" ? (
              <CardBack card={card} />
            ) : (
              <Button variant="secondary" size="lg" className="mt-12 min-w-44" onClick={() => setRevealed(true)}>
                Kartı çevir <Kbd>Boşluk</Kbd>
              </Button>
            )
          ) : (
            <ul className="mt-10 w-full space-y-2">
              {choices!.map((option, i) => {
                const isCorrect = option === correctAnswer;
                const isPicked = option === picked;
                const answered = phase === "answered";
                return (
                  <li key={option}>
                    <button
                      type="button"
                      onClick={() => pick(option)}
                      disabled={answered || saving}
                      className={cn(
                        "flex min-h-12 w-full items-center gap-3 rounded-lg px-4 py-2.5 text-left text-[15px] transition-[background-color,box-shadow] duration-100",
                        answered && isCorrect
                          ? "bg-status-learned/10 text-fg ring-1 ring-status-learned ring-inset"
                          : answered && isPicked
                            ? "bg-danger/8 text-fg ring-1 ring-danger ring-inset"
                            : answered
                              ? "bg-subtle text-faint"
                              : "bg-subtle text-fg ring-1 ring-transparent ring-inset hover:bg-hover hover:ring-line-strong",
                      )}
                    >
                      <Kbd className="opacity-60">{i + 1}</Kbd>
                      <span className={cn("min-w-0 flex-1", mode === "tr-en" && "font-serif text-[17px]")}>{option}</span>
                      {answered && isCorrect ? <CheckIcon size={16} className="text-status-learned" /> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {!asFlashcard && phase === "answered" ? <CardBack card={card} compact /> : null}

          {error ? (
            <p role="alert" className="mt-6 text-[13px] text-danger">
              {error}
            </p>
          ) : null}

          <div className="mt-8 w-full">
            {phase === "answered" && outcome ? (
              <div className="flex flex-col items-center gap-3 animate-fade-in">
                <p className={cn("text-[13px] font-medium", outcome.correct ? "text-status-learned" : "text-danger")}>
                  {outcome.correct ? "Doğru" : "Bilemedin — oturum sonunda tekrar sorulacak"}
                  {outcome.interval !== null ? (
                    <span className="font-normal text-muted"> · sonraki tekrar {formatInterval(outcome.interval)}</span>
                  ) : null}
                </p>
                <Button variant="primary" size="lg" className="min-w-44" onClick={next}>
                  Devam <Kbd className="bg-white/20 dark:bg-black/15">Enter</Kbd>
                </Button>
              </div>
            ) : asFlashcard && revealed ? (
              <div className="flex flex-col items-center gap-4 animate-fade-in">
                <div className="grid w-full max-w-sm grid-cols-2 gap-2">
                  <Button size="lg" onClick={() => void submit(false)} disabled={saving} className="hover:text-danger">
                    Bilemedim <Kbd>1</Kbd>
                  </Button>
                  <Button variant="primary" size="lg" onClick={() => void submit(true)} disabled={saving}>
                    Bildim <Kbd className="bg-white/20 dark:bg-black/15">2</Kbd>
                  </Button>
                </div>
                {!current.retry ? (
                  <Button variant="ghost" size="sm" onClick={() => void markLearned()} disabled={saving}>
                    Öğrenildi olarak işaretle, artık sorma
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}

function CardBack({ card, compact = false }: { card: SessionCard; compact?: boolean }) {
  return (
    <div className={cn("w-full text-left animate-rise-in", compact ? "mt-6" : "mt-10")}>
      <div className="rounded-xl bg-subtle px-5 py-4">
        {!compact ? (
          card.meaning ? (
            <p className="text-xl font-semibold text-fg">{card.meaning}</p>
          ) : (
            <p className="text-[13px] text-muted">
              Türkçe anlamı girilmemiş.{" "}
              <Link href={`/vocabulary?word=${card.id}`} className="font-medium text-accent hover:underline">
                Şimdi ekle
              </Link>
            </p>
          )
        ) : (
          <p className="text-sm text-fg">
            <span className="font-serif text-[17px] font-semibold">{card.word}</span>
            {card.meaning ? <span className="text-muted"> — {card.meaning}</span> : null}
          </p>
        )}
        {card.definition ? <p className="mt-1 text-[13px] text-muted">{card.definition}</p> : null}
        {card.exampleSentence ? (
          <p className="mt-3 border-l-2 border-line-strong pl-3 font-serif text-[15px] leading-snug text-muted">
            <HighlightedSentence sentence={card.exampleSentence} word={card.word} />
          </p>
        ) : null}
      </div>
    </div>
  );
}

function SessionSummary({
  mode,
  results,
  learnedCount,
}: {
  mode: LearningMode;
  results: Record<string, boolean>;
  learnedCount: number;
}) {
  const values = Object.values(results);
  const correct = values.filter(Boolean).length;
  const wrong = values.length - correct;
  const accuracy = values.length > 0 ? Math.round((correct / values.length) * 100) : null;
  return (
    <div className="mx-auto flex min-h-full w-full max-w-md flex-col items-center justify-center px-6 py-16 text-center animate-rise-in">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-status-learned/12 text-status-learned">
        <CheckIcon size={20} />
      </div>
      <h2 className="mt-4 text-title font-semibold text-fg">Oturum tamamlandı</h2>
      <p className="mt-1 text-[13px] text-muted">{MODE_LABELS[mode].title} · tüm cevaplar kaydedildi</p>
      {accuracy !== null ? (
        <p className="mt-6 text-display font-semibold tabular-nums text-fg">
          %{accuracy}
          <span className="ml-2 text-sm font-normal text-muted">doğru</span>
        </p>
      ) : null}
      <dl className="mt-6 flex justify-center gap-10 text-sm">
        <SummaryStat label="Doğru" value={correct} className="text-status-learned" />
        <SummaryStat label="Yanlış" value={wrong} className="text-danger" />
        <SummaryStat label="Öğrenildi" value={learnedCount} className="text-fg" />
      </dl>
      <div className="mt-10 flex justify-center gap-2">
        <ButtonLink href="/learning" variant="primary" size="lg">
          Learning&apos;e dön
        </ButtonLink>
        <ButtonLink href="/vocabulary" variant="ghost" size="lg">
          Kelimeler
        </ButtonLink>
      </div>
    </div>
  );
}

function SummaryStat({ label, value, className }: { label: string; value: number; className?: string }) {
  return (
    <div>
      <dd className={cn("text-[22px] font-semibold tabular-nums", className)}>{value}</dd>
      <dt className="text-xs text-muted">{label}</dt>
    </div>
  );
}
