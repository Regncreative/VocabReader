import Link from "next/link";
import type { ReactNode } from "react";
import { BoltIcon, FlameIcon, TrophyIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { DAILY_XP_GOAL, GAME_INFO, GAME_TONE, type GameId } from "@/lib/gamification";
import type { PlayerStats } from "@/server/services/practice-service";

/** Oyuncu kartı: seviye, XP çubuğu, seri ve günlük hedef halkası. */
export function PlayerCard({ stats }: { stats: PlayerStats }) {
  const goal = Math.min(1, stats.xpToday / DAILY_XP_GOAL);
  const goalDone = stats.xpToday >= DAILY_XP_GOAL;
  return (
    <section
      aria-label="Oyuncu durumu"
      className="game-surface relative overflow-hidden rounded-[24px] p-5 ring-1 ring-line sm:p-6"
    >
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <div className="relative shrink-0">
            <div className="flex h-16 w-16 rotate-3 items-center justify-center rounded-2xl bg-game-b text-white shadow-[0_5px_0_0_rgb(0_0_0/0.18)]">
              <div className="-rotate-3 text-center leading-none">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-white/75">Lv</div>
                <div className="text-[26px] font-black tabular-nums">{stats.level}</div>
              </div>
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[17px] font-bold text-game-ink">{stats.title}</div>
            <div className="mt-0.5 text-xs text-muted">
              <span className="font-semibold tabular-nums text-game-ink">{stats.xp.toLocaleString("tr-TR")}</span> toplam XP ·
              sonraki seviyeye <span className="tabular-nums">{(stats.xpForNext - stats.xpIntoLevel).toLocaleString("tr-TR")}</span> XP
            </div>
            <div
              className="mt-2.5 h-3 overflow-hidden rounded-full bg-game-ink/8"
              role="progressbar"
              aria-label="Seviye ilerlemesi"
              aria-valuemin={0}
              aria-valuemax={stats.xpForNext}
              aria-valuenow={stats.xpIntoLevel}
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-game-b to-game-c"
                style={{ width: `${Math.max(3, Math.round(stats.progress * 100))}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <StatBubble
            icon={<FlameIcon size={20} className={stats.streak > 0 ? "animate-wiggle" : undefined} />}
            tone={stats.streak > 0 ? "bg-game-a text-white" : "bg-elevated text-faint ring-1 ring-line"}
            value={stats.streak}
            label={stats.streak > 0 ? (stats.activeToday ? "gün seri" : "bugün sürdür!") : "seri yok"}
          />
          <GoalRing value={goal} done={goalDone} xpToday={stats.xpToday} />
        </div>
      </div>
    </section>
  );
}

function StatBubble({ icon, tone, value, label }: { icon: ReactNode; tone: string; value: number; label: string }) {
  return (
    <div className="flex items-center gap-2.5 rounded-2xl bg-elevated px-3 py-2 ring-1 ring-line">
      <div className={cn("flex h-10 w-10 items-center justify-center rounded-xl", tone)}>{icon}</div>
      <div className="leading-tight">
        <div className="text-lg font-black tabular-nums text-game-ink">{value}</div>
        <div className="text-2xs text-muted">{label}</div>
      </div>
    </div>
  );
}

function GoalRing({ value, done, xpToday }: { value: number; done: boolean; xpToday: number }) {
  const r = 18;
  const c = 2 * Math.PI * r;
  return (
    <div className="flex items-center gap-2.5 rounded-2xl bg-elevated px-3 py-2 ring-1 ring-line" title="Günlük XP hedefi">
      <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true" className="-rotate-90">
        <circle cx="22" cy="22" r={r} fill="none" strokeWidth="5" className="stroke-game-ink/8" />
        <circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - value)}
          className={cn("transition-[stroke-dashoffset] duration-700", done ? "stroke-game-c" : "stroke-game-d")}
        />
      </svg>
      <div className="leading-tight">
        <div className="text-lg font-black tabular-nums text-game-ink">
          {xpToday}
          <span className="text-xs font-semibold text-faint">/{DAILY_XP_GOAL}</span>
        </div>
        <div className="text-2xs text-muted">{done ? "hedef tamam!" : "bugünkü XP"}</div>
      </div>
    </div>
  );
}

const TILE_TONE = GAME_TONE;

/** Renkli oyun kartı. `disabledReason` verilirse oynanamaz ve nedeni gösterilir. */
export function GameTile({
  game,
  count,
  countLabel,
  best,
  disabledReason,
  index = 0,
}: {
  game: GameId;
  count: number;
  countLabel: string;
  best: number | null;
  disabledReason?: string | null;
  index?: number;
}) {
  const info = GAME_INFO[game];
  const body = (
    <>
      <div className="pointer-events-none absolute -right-6 -top-6 h-28 w-28 rounded-full bg-white/10" />
      <div className="pointer-events-none absolute -bottom-10 right-10 h-24 w-24 rounded-full bg-black/5" />
      <div className="flex items-start justify-between gap-3">
        <TileArt game={game} />
        <span className="rounded-full bg-white/20 px-2.5 py-1 text-2xs font-semibold text-white backdrop-blur">{info.tagline}</span>
      </div>
      <h3 className="mt-5 text-xl font-extrabold tracking-tight">{info.title}</h3>
      <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-white/80">{info.description}</p>
      <div className="mt-auto flex items-end justify-between gap-3 pt-5">
        <div className="text-xs text-white/80">
          <div className="tabular-nums">
            <span className="font-bold text-white">{count}</span> {countLabel}
          </div>
          {best != null ? (
            <div className="mt-0.5 flex items-center gap-1 tabular-nums">
              <TrophyIcon size={12} /> Rekor {best.toLocaleString("tr-TR")}
            </div>
          ) : null}
        </div>
        {disabledReason ? (
          <span className="max-w-[60%] text-right text-2xs font-medium text-white/85">{disabledReason}</span>
        ) : (
          <span className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white px-4 text-[13px] font-bold text-[#1b1640] shadow-[0_3px_0_0_rgb(0_0_0/0.15)] transition-transform group-hover:scale-105">
            <BoltIcon size={13} /> Oyna
          </span>
        )}
      </div>
    </>
  );

  const className = cn(
    "group relative flex min-h-[230px] flex-col overflow-hidden rounded-[22px] p-5 text-white",
    "shadow-[0_6px_0_0_rgb(0_0_0/0.14)] transition-[translate,box-shadow] duration-200",
    TILE_TONE[game],
  );
  const style = { animationDelay: `${index * 70}ms` };

  if (disabledReason) {
    return (
      <div className="animate-deal" style={style}>
        <div className={cn(className, "h-full opacity-60 saturate-[.35]")} aria-disabled="true">
          {body}
        </div>
      </div>
    );
  }
  return (
    <div className="animate-deal" style={style}>
      <Link
        href={info.href}
        className={cn(
          className,
          "h-full hover:-translate-y-1 hover:shadow-[0_10px_0_0_rgb(0_0_0/0.14)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-game-b/40",
        )}
      >
        {body}
      </Link>
    </div>
  );
}

/** Her oyun için küçük CSS çizimi. */
function TileArt({ game }: { game: GameId }) {
  if (game === "spell") {
    return (
      <div className="flex h-14 items-center gap-1" aria-hidden="true">
        {["c", "a", "t"].map((ch, i) => (
          <span
            key={ch}
            className={cn(
              "flex h-10 w-8 items-center justify-center rounded-lg font-mono text-lg font-black uppercase transition-transform duration-300",
              i < 2 ? "bg-white text-[#4f7cff]" : "bg-white/30 text-white",
              i === 1 && "group-hover:-translate-y-1",
            )}
          >
            {i < 2 ? ch : "_"}
          </span>
        ))}
      </div>
    );
  }
  if (game === "cloze") {
    return (
      <div className="flex h-14 w-24 flex-col justify-center gap-1.5" aria-hidden="true">
        <div className="flex gap-1">
          <span className="h-2.5 w-7 rounded-full bg-white/50" />
          <span className="h-2.5 w-9 rounded-full border-2 border-dashed border-white transition-colors group-hover:bg-white" />
        </div>
        <div className="flex gap-1">
          <span className="h-2.5 w-10 rounded-full bg-white/50" />
          <span className="h-2.5 w-5 rounded-full bg-white/50" />
        </div>
      </div>
    );
  }
  if (game === "builder") {
    return (
      <div className="flex h-14 flex-wrap content-center gap-1" aria-hidden="true">
        {["I", "love", "books"].map((w, i) => (
          <span
            key={w}
            className={cn(
              "rounded-md bg-white px-1.5 py-0.5 font-serif text-xs font-bold text-[#0e9f6e] shadow-sm transition-transform duration-300",
              i === 2 && "group-hover:rotate-6",
            )}
          >
            {w}
          </span>
        ))}
      </div>
    );
  }
  if (game === "flip") {
    return (
      <div className="relative h-14 w-14" aria-hidden="true">
        <div className="absolute left-1 top-1 h-12 w-9 -rotate-12 rounded-lg bg-white/35" />
        <div className="absolute left-4 top-0 flex h-12 w-9 rotate-6 items-center justify-center rounded-lg bg-white font-serif text-lg font-bold text-game-b shadow-sm transition-transform duration-300 group-hover:rotate-12">
          Aa
        </div>
      </div>
    );
  }
  if (game === "quiz") {
    return (
      <div className="grid h-14 w-14 grid-cols-2 gap-1 transition-transform duration-300 group-hover:rotate-6" aria-hidden="true">
        <div className="rounded-md bg-game-a" />
        <div className="rounded-md bg-game-b" />
        <div className="rounded-md bg-game-c" />
        <div className="rounded-md bg-white" />
      </div>
    );
  }
  if (game === "match") {
    return (
      <div className="grid h-14 w-14 grid-cols-3 gap-1" aria-hidden="true">
        {Array.from({ length: 9 }, (_, i) => (
          <div
            key={i}
            className={cn(
              "rounded-[4px] transition-colors duration-300",
              i === 1 || i === 6 ? "bg-white group-hover:bg-game-d" : "bg-white/30",
            )}
          />
        ))}
      </div>
    );
  }
  return (
    <div className="relative flex h-14 w-14 items-center justify-center" aria-hidden="true">
      <div className="absolute h-12 w-10 rotate-6 rounded-lg bg-white/30" />
      <div className="relative flex h-12 w-10 -rotate-6 items-center justify-center rounded-lg bg-white text-2xl font-black text-game-a shadow-sm transition-transform duration-300 group-hover:animate-wiggle">
        ?
      </div>
    </div>
  );
}
