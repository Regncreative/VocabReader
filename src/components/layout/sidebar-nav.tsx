"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentType, ReactNode } from "react";
import {
  BoltIcon,
  DashboardIcon,
  FlameIcon,
  LearningIcon,
  LibraryIcon,
  SettingsIcon,
  StatisticsIcon,
  VocabularyIcon,
} from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { DAILY_XP_GOAL } from "@/lib/gamification";
import { OpenPdfNavButton } from "@/components/library/upload-pdf-button";
import { PanelToggle } from "./panel-toggle";

export type SidebarData = {
  pdfs: number;
  words: number;
  /** Bugün çalışılabilecek kart */
  study: number;
  lastPdf: { id: string; filename: string; page: number; total: number } | null;
  player: { level: number; title: string; progress: number; streak: number; activeToday: boolean; xpToday: number };
};

type Tone = "a" | "b" | "c" | "d" | "e";

type Item = {
  href: string;
  label: string;
  icon: ComponentType<{ size?: number }>;
  tone: Tone;
  matches?: string[];
  meta?: (d: SidebarData) => ReactNode;
};

/** Her modülün rengi; aktif öğede ikon karesi bu renkle dolar. */
const TONE: Record<Tone, { chip: string; icon: string }> = {
  a: { chip: "bg-game-a", icon: "text-game-a" },
  b: { chip: "bg-game-b", icon: "text-game-b" },
  c: { chip: "bg-game-c", icon: "text-game-c" },
  d: { chip: "bg-game-d", icon: "text-game-d" },
  e: { chip: "bg-[#5b8cff]", icon: "text-[#7ea6ff]" },
};

const countPill = (n: number) =>
  n > 0 ? <span className="rounded-full bg-white/8 px-2 text-2xs font-semibold leading-5 text-side-muted">{n}</span> : null;

const GROUPS: { label: string | null; items: Item[] }[] = [
  { label: null, items: [{ href: "/", label: "Dashboard", icon: DashboardIcon, tone: "b" }] },
  {
    label: "Okuma",
    items: [
      { href: "/library", label: "PDF Library", icon: LibraryIcon, tone: "a", matches: ["/reader"], meta: (d) => countPill(d.pdfs) },
      { href: "/vocabulary", label: "Vocabulary", icon: VocabularyIcon, tone: "c", meta: (d) => countPill(d.words) },
    ],
  },
  {
    label: "Çalışma",
    items: [
      {
        href: "/learning",
        label: "Oyunlar & Tekrar",
        icon: LearningIcon,
        tone: "d",
        meta: (d) =>
          d.study > 0 ? (
            <span className="rounded-full bg-game-d px-2 text-2xs font-bold leading-5 text-[#2a1a00]" title="Bugün tekrar edilecek kart">
              {d.study}
            </span>
          ) : null,
      },
      { href: "/statistics", label: "Statistics", icon: StatisticsIcon, tone: "e" },
    ],
  },
];

const SETTINGS: Item = { href: "/settings", label: "Settings", icon: SettingsIcon, tone: "b" };
const ALL = [...GROUPS.flatMap((g) => g.items), SETTINGS];

function resolveActive(pathname: string | null): string | null {
  if (!pathname) return null;
  if (pathname === "/") return "/";
  const item = ALL.find(
    (i) => i.href !== "/" && [i.href, ...(i.matches ?? [])].some((p) => pathname === p || pathname.startsWith(`${p}/`)),
  );
  return item?.href ?? null;
}

function NavItem({ item, active, data }: { item: Item; active: boolean; data: SidebarData | null }) {
  const Icon = item.icon;
  const meta = data && item.meta ? item.meta(data) : null;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      title={item.label}
      data-fly-target={item.href === "/vocabulary" ? "vocabulary" : undefined}
      className={cn(
        "group relative flex h-10 items-center gap-3 rounded-xl px-2 text-[13px] font-semibold transition-colors duration-150",
        "justify-center md:justify-start",
        active ? "bg-side-active text-side-fg" : "text-side-muted hover:bg-side-hover hover:text-side-fg",
      )}
    >
      {active ? <span className="absolute -left-2 top-2 bottom-2 w-1 rounded-r-full bg-white/80" aria-hidden="true" /> : null}
      <span
        className={cn(
          "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-[background-color,transform] duration-200",
          active ? cn(TONE[item.tone].chip, "text-white shadow-[0_2px_0_0_rgb(0_0_0/0.25)]") : cn("bg-white/5", TONE[item.tone].icon, "group-hover:scale-105"),
        )}
      >
        <Icon size={15} />
      </span>
      <span className="hidden flex-1 truncate md:inline">{item.label}</span>
      {meta !== null && meta !== undefined ? <span className="hidden md:inline">{meta}</span> : null}
    </Link>
  );
}

/** Oyuncu kartı: seviye, XP, seri, günlük hedef. Dar sidebar'da yalnızca seviye rozeti. */
function PlayerCard({ player }: { player: SidebarData["player"] | null }) {
  if (!player) {
    return <div className="mx-2 h-[92px] animate-pulse rounded-2xl bg-white/5 max-md:h-10 max-md:w-10 max-md:mx-auto" />;
  }
  const goal = Math.min(1, player.xpToday / DAILY_XP_GOAL);
  return (
    <Link
      href="/learning"
      title={`Seviye ${player.level} · ${player.title}`}
      className="group mx-2 block rounded-2xl bg-white/[0.04] p-2 ring-1 ring-side-line transition-colors hover:bg-white/[0.07] md:p-3"
    >
      <div className="flex items-center justify-center gap-3 md:justify-start">
        <span className="flex h-9 w-9 shrink-0 rotate-[-6deg] items-center justify-center rounded-xl bg-game-d text-[15px] font-black text-[#2a1a00] shadow-[0_3px_0_0_rgb(0_0_0/0.3)] transition-transform group-hover:rotate-0">
          {player.level}
        </span>
        <span className="hidden min-w-0 flex-1 md:block">
          <span className="block truncate text-[13px] font-bold text-side-fg">{player.title}</span>
          <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-white/10">
            <span
              className="block h-full rounded-full bg-gradient-to-r from-game-b to-game-c"
              style={{ width: `${Math.max(4, Math.round(player.progress * 100))}%` }}
            />
          </span>
        </span>
      </div>
      <div className="mt-2.5 hidden items-center justify-between text-2xs font-semibold md:flex">
        <span className={cn("flex items-center gap-1", player.streak > 0 ? "text-game-a" : "text-side-faint")}>
          <FlameIcon size={13} className={player.streak > 0 ? "animate-wiggle" : undefined} />
          {player.streak > 0 ? `${player.streak} gün seri` : "Seri yok"}
        </span>
        <span className={cn("flex items-center gap-1 tabular-nums", goal >= 1 ? "text-game-c" : "text-game-d")}>
          <BoltIcon size={12} /> {player.xpToday}/{DAILY_XP_GOAL} XP
        </span>
      </div>
    </Link>
  );
}

/** URL'ye bağlı aktif durum. Dinamik rotalarda askıya alınabildiği için Suspense içinde kullanılır. */
export function SidebarNav({ data }: { data: SidebarData | null }) {
  const pathname = usePathname();
  return <SidebarNavView data={data} active={resolveActive(pathname)} />;
}

/** Kancasız görünüm: Suspense yedeği olarak da (aktif durum olmadan) kullanılır. */
export function SidebarNavView({ data, active }: { data: SidebarData | null; active: string | null }) {
  return (
    <nav aria-label="Ana gezinme" className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-2">
        <PlayerCard player={data?.player ?? null} />

        <div className="mt-3 px-2">
          <OpenPdfNavButton />
        </div>

        {GROUPS.map((group, gi) => (
          <div key={gi} className={cn("px-2", group.label ? "mt-5" : "mt-3")}>
            {group.label ? (
              <div className="mb-1.5 hidden px-2 text-[10px] font-bold uppercase tracking-[0.12em] text-side-faint md:block">
                {group.label}
              </div>
            ) : null}
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <li key={item.href}>
                  <NavItem item={item} active={active === item.href} data={data} />
                </li>
              ))}
            </ul>
          </div>
        ))}

        {data?.lastPdf ? <ContinueReading pdf={data.lastPdf} /> : null}
      </div>

      <div className="space-y-0.5 border-t border-side-line px-2 pb-3 pt-2">
        <NavItem item={SETTINGS} active={active === SETTINGS.href} data={data} />
        <PanelToggle />
      </div>
    </nav>
  );
}

function ContinueReading({ pdf }: { pdf: NonNullable<SidebarData["lastPdf"]> }) {
  const pct = Math.round((pdf.page / Math.max(1, pdf.total)) * 100);
  const name = pdf.filename.replace(/\.pdf$/i, "");
  return (
    <div className="mt-5 hidden px-2 md:block">
      <div className="mb-1.5 px-2 text-[10px] font-bold uppercase tracking-[0.12em] text-side-faint">Okumaya devam et</div>
      <Link
        href={`/reader/${pdf.id}`}
        title={pdf.filename}
        className="group flex items-center gap-3 rounded-2xl bg-white/[0.04] p-2.5 ring-1 ring-side-line transition-colors hover:bg-white/[0.08]"
      >
        <span className="relative flex h-12 w-9 shrink-0 items-end overflow-hidden rounded-md bg-gradient-to-br from-game-a to-game-b shadow-[0_3px_8px_-2px_rgb(0_0_0/0.5)] transition-transform group-hover:-rotate-3">
          <span className="absolute inset-y-0 left-1 w-px bg-white/30" />
          <span className="w-full bg-black/25 py-0.5 text-center text-[8px] font-bold text-white">PDF</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold text-side-fg">{name}</span>
          <span className="mt-1.5 flex items-center gap-2">
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
              <span className="block h-full rounded-full bg-game-a" style={{ width: `${pct}%` }} />
            </span>
            <span className="text-2xs tabular-nums text-side-faint">
              {pdf.page}/{pdf.total}
            </span>
          </span>
        </span>
      </Link>
    </div>
  );
}
