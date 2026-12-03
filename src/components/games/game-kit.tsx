"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

const noopSubscribe = () => () => {};
import { FocusMode } from "@/components/layout/focus-mode";
import { buttonClasses } from "@/components/ui/button";
import { BoltIcon, CloseIcon, FlameIcon, TrophyIcon, VolumeIcon, VolumeOffIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { confetti } from "@/lib/confetti";
import { sfx, type SfxName } from "@/lib/sfx";
import { useUiStore } from "@/stores/ui-store";

/** Ses tercihine uyan efekt çalar. */
export function useSfx() {
  return useCallback((name: SfxName) => {
    if (useUiStore.getState().soundOn) sfx[name]();
  }, []);
}

export function SoundToggle() {
  const soundOn = useUiStore((s) => s.soundOn);
  const toggle = useUiStore((s) => s.toggleSound);
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={soundOn}
      aria-label={soundOn ? "Sesi kapat" : "Sesi aç"}
      title={soundOn ? "Sesi kapat" : "Sesi aç"}
      className={buttonClasses("ghost", "icon-sm")}
    >
      {soundOn ? <VolumeIcon size={15} /> : <VolumeOffIcon size={15} />}
    </button>
  );
}

/** Oyun ekranı çerçevesi: odak modu, renkli zemin, üst bar. */
export function GameShell({
  title,
  subtitle,
  score,
  combo = 0,
  progress,
  right,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  score?: number;
  combo?: number;
  /** 0–1 arası; verilirse üstte ilerleme çubuğu */
  progress?: number;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="game-surface relative flex min-h-full flex-col">
      <FocusMode />
      <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-3 px-4 sm:px-5">
        <Link href="/learning" aria-label="Oyundan çık" title="Oyundan çık" className={buttonClasses("ghost", "icon-sm")}>
          <CloseIcon size={15} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-semibold text-game-ink">{title}</div>
          {subtitle ? <div className="truncate text-2xs text-muted">{subtitle}</div> : null}
        </div>
        <ComboBadge combo={combo} />
        {score !== undefined ? <ScorePill score={score} /> : null}
        {right}
        <SoundToggle />
      </header>
      {progress !== undefined ? (
        <div className="mx-4 h-1.5 overflow-hidden rounded-full bg-game-ink/8 sm:mx-5">
          <div
            className="h-full rounded-full bg-gradient-to-r from-game-b to-game-c transition-[width] duration-500 ease-out"
            style={{ width: `${Math.round(Math.max(0, Math.min(1, progress)) * 100)}%` }}
          />
        </div>
      ) : null}
      <div className="relative flex flex-1 flex-col">{children}</div>
    </div>
  );
}

/** Skor: değişince yumuşakça sayar ve "pop" yapar. */
export function ScorePill({ score }: { score: number }) {
  const shown = useCountUp(score, 450);
  return (
    <div
      className="flex items-center gap-1.5 rounded-full bg-elevated px-3 py-1 text-[13px] font-semibold tabular-nums text-game-ink shadow-xs ring-1 ring-line"
      title="Puan"
    >
      <span key={score} className="inline-flex animate-pop">
        <BoltIcon size={13} className="text-game-d" />
      </span>
      {shown.toLocaleString("tr-TR")}
    </div>
  );
}

export function ComboBadge({ combo }: { combo: number }) {
  if (combo < 2) return null;
  const hot = combo >= 5;
  return (
    <div
      key={combo}
      className={cn(
        "flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums text-white animate-pop",
        hot ? "bg-game-a" : "bg-game-d",
      )}
      title="Art arda doğru"
    >
      <FlameIcon size={13} className={hot ? "animate-wiggle" : undefined} />×{combo}
    </div>
  );
}

/** Sayıyı hedefe doğru animasyonla yaklaştırır. */
export function useCountUp(target: number, durationMs = 600) {
  const [value, setValue] = useState(target);
  const valueRef = useRef(target);
  useEffect(() => {
    const from = valueRef.current;
    if (from === target) return;
    const start = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / durationMs);
      const eased = 1 - Math.pow(1 - k, 3);
      const v = Math.round(from + (target - from) * eased);
      valueRef.current = v;
      setValue(v);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs]);
  return value;
}

/** "+15" gibi yükselip kaybolan puan baloncukları. */
export type FloatingPoint = { id: number; text: string; tone: "good" | "bad" };

export function useFloatingPoints() {
  const [items, setItems] = useState<FloatingPoint[]>([]);
  const nextId = useRef(1);
  const push = useCallback((text: string, tone: FloatingPoint["tone"] = "good") => {
    const id = nextId.current++;
    setItems((list) => [...list, { id, text, tone }]);
    setTimeout(() => setItems((list) => list.filter((i) => i.id !== id)), 950);
  }, []);
  return { items, push };
}

export function FloatingPoints({ items, className }: { items: FloatingPoint[]; className?: string }) {
  return (
    <div className={cn("pointer-events-none absolute left-1/2 top-0 z-30", className)} aria-hidden="true">
      {items.map((i) => (
        <span
          key={i.id}
          className={cn(
            "absolute left-0 top-0 whitespace-nowrap text-2xl font-extrabold drop-shadow-sm animate-float-up",
            i.tone === "good" ? "text-game-c" : "text-game-a",
          )}
        >
          {i.text}
        </span>
      ))}
    </div>
  );
}

/** Sonuç ekranı: büyük skor, yıldızlar, istatistikler, rekor rozeti, konfeti. */
export function ResultScreen({
  title,
  score,
  scoreLabel = "puan",
  stars,
  stats,
  isBest,
  previousBest,
  message,
  actions,
}: {
  title: string;
  score: number;
  scoreLabel?: string;
  /** 0–3 */
  stars: number;
  stats: { label: string; value: ReactNode; tone?: "good" | "bad" | "neutral" }[];
  isBest?: boolean;
  previousBest?: number | null;
  message?: ReactNode;
  actions: ReactNode;
}) {
  const play = useSfx();
  const shown = useCountUp(score, 1100);
  const fired = useRef(false);

  useEffect(() => {
    if (fired.current) return;
    fired.current = true;
    if (stars >= 2 || isBest) {
      play("win");
      const t = setTimeout(() => confetti({ count: isBest ? 180 : 110 }), 150);
      return () => clearTimeout(t);
    }
  }, [stars, isBest, play]);

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-6 py-12 text-center">
      <div className="flex gap-2" aria-label={`${stars} yıldız`}>
        {[0, 1, 2].map((i) => (
          <Star key={i} filled={i < stars} delay={200 + i * 180} big={i === 1} />
        ))}
      </div>
      <h2 className="mt-5 text-title font-bold text-game-ink animate-rise-in">{title}</h2>
      {message ? <p className="mt-1 text-[13px] text-muted">{message}</p> : null}

      <div className="mt-6 animate-pop">
        <div className="text-[56px] font-extrabold leading-none tracking-tight tabular-nums text-game-ink">
          {shown.toLocaleString("tr-TR")}
        </div>
        <div className="mt-1 text-xs font-medium uppercase tracking-wider text-muted">{scoreLabel}</div>
      </div>

      {isBest ? (
        <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-game-d px-3 py-1 text-xs font-bold text-white animate-glow">
          <TrophyIcon size={13} /> Yeni rekor!
        </div>
      ) : previousBest != null ? (
        <div className="mt-4 text-xs text-muted">
          Rekorun: <span className="font-semibold tabular-nums text-game-ink">{previousBest.toLocaleString("tr-TR")}</span>
        </div>
      ) : null}

      <dl className="mt-8 grid w-full grid-cols-3 gap-2">
        {stats.map((s, i) => (
          <div
            key={s.label}
            className="rounded-2xl bg-elevated px-2 py-3 shadow-xs ring-1 ring-line animate-deal"
            style={{ animationDelay: `${300 + i * 90}ms` }}
          >
            <dd
              className={cn(
                "text-xl font-bold tabular-nums",
                s.tone === "good" ? "text-game-c" : s.tone === "bad" ? "text-game-a" : "text-game-ink",
              )}
            >
              {s.value}
            </dd>
            <dt className="mt-0.5 text-2xs text-muted">{s.label}</dt>
          </div>
        ))}
      </dl>

      <div className="mt-8 flex w-full flex-col gap-2 sm:flex-row sm:justify-center">{actions}</div>
    </div>
  );
}

function Star({ filled, delay, big }: { filled: boolean; delay: number; big?: boolean }) {
  const size = big ? 54 : 42;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={cn("animate-deal", big && "-mt-2")}
      style={{ animationDelay: `${delay}ms` }}
      aria-hidden="true"
    >
      <path
        d="M12 2.8l2.8 5.7 6.3.9-4.55 4.43 1.07 6.27L12 17.13 6.38 20.1l1.07-6.27L2.9 9.4l6.3-.9L12 2.8z"
        fill={filled ? "var(--game-d)" : "color-mix(in srgb, var(--game-ink) 10%, transparent)"}
        stroke={filled ? "color-mix(in srgb, var(--game-d) 70%, black)" : "transparent"}
        strokeWidth="1"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Oyunlara özel büyük, renkli düğme. */
export function GameButton({
  tone = "b",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "a" | "b" | "c" | "d" | "plain" }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "inline-flex h-12 items-center justify-center gap-2 rounded-2xl px-6 text-[15px] font-bold transition-[transform,box-shadow,filter] duration-150",
        "shadow-[0_4px_0_0_rgb(0_0_0/0.18)] hover:brightness-105 active:translate-y-[3px] active:shadow-[0_1px_0_0_rgb(0_0_0/0.18)]",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-game-b disabled:pointer-events-none disabled:opacity-50",
        tone === "a" && "bg-game-a text-white",
        tone === "b" && "bg-game-b text-white",
        tone === "c" && "bg-game-c text-white",
        tone === "d" && "bg-game-d text-white",
        tone === "plain" && "bg-elevated text-game-ink ring-1 ring-line",
        className,
      )}
    />
  );
}

export function GameLinkButton({
  href,
  tone = "b",
  className,
  children,
}: {
  href: string;
  tone?: "a" | "b" | "c" | "d" | "plain";
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex h-12 items-center justify-center gap-2 rounded-2xl px-6 text-[15px] font-bold transition-[transform,box-shadow,filter] duration-150",
        "shadow-[0_4px_0_0_rgb(0_0_0/0.18)] hover:brightness-105 active:translate-y-[3px] active:shadow-[0_1px_0_0_rgb(0_0_0/0.18)]",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-game-b",
        tone === "a" && "bg-game-a text-white",
        tone === "b" && "bg-game-b text-white",
        tone === "c" && "bg-game-c text-white",
        tone === "d" && "bg-game-d text-white",
        tone === "plain" && "bg-elevated text-game-ink ring-1 ring-line",
        className,
      )}
    >
      {children}
    </Link>
  );
}

/** Telaffuz düğmesi (tarayıcının sesli okuması). Ses desteklenmiyorsa görünmez. */
export function SpeakButton({ text, className, label }: { text: string; className?: string; label?: string }) {
  // Sunucuda false, istemcide gerçek değer (hydration uyumlu)
  const supported = useSyncExternalStore(noopSubscribe, () => "speechSynthesis" in window, () => false);
  if (!supported) return null;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        void import("@/lib/speech").then((m) => m.speak(text));
      }}
      aria-label={label ?? `“${text}” telaffuzunu dinle`}
      title="Dinle"
      className={cn(
        "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-game-b/12 text-game-b transition-[transform,background-color] hover:scale-105 hover:bg-game-b/20",
        className,
      )}
    >
      <VolumeIcon size={16} />
    </button>
  );
}
