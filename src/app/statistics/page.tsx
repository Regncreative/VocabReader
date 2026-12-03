import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  BoltIcon,
  CheckIcon,
  FlameIcon,
  StatisticsIcon,
  TrophyIcon,
} from "@/components/ui/icons";
import {
  Card,
  Page,
  PageHeader,
  Skeleton,
  StatTile,
} from "@/components/ui/page";
import { WordBadge } from "@/components/vocabulary/word-chip-card";
import { cn } from "@/lib/cn";
import { GAME_INFO, GAME_TONE, GAMES } from "@/lib/gamification";
import { getDb } from "@/server/db";
import { getStatistics, type HeatDay } from "@/server/queries/statistics";
import { getPlayerStats } from "@/server/services/practice-service";

export const metadata: Metadata = { title: "Statistics" };

export default function StatisticsPage() {
  return (
    <Page width="wide">
      <PageHeader
        title="Statistics"
        icon={<StatisticsIcon size={22} />}
        tone="b"
        description="Okuma, tekrar ve oyun geçmişin. Tüm sayılar bu bilgisayardaki veritabanından."
      />
      <Suspense
        fallback={
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-20 rounded-[18px]" />
              ))}
            </div>
            <Skeleton className="h-52 rounded-[20px]" />
          </div>
        }
      >
        <StatisticsContent />
      </Suspense>
    </Page>
  );
}

const pct = (a: number, b: number) =>
  b > 0 ? Math.round((a / b) * 100) : null;
const dayLabel = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "long",
  weekday: "long",
});
const monthShort = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "short",
});

async function StatisticsContent() {
  await connection();
  const db = await getDb();
  const now = new Date();
  const [s, player] = await Promise.all([
    getStatistics(db, now),
    getPlayerStats(db, now),
  ]);
  const reviewAcc = pct(s.reviews.correct, s.reviews.total);
  const practiceAcc = pct(s.practice.correct, s.practice.total);
  const maxWeek = Math.max(1, ...s.weeks.map((w) => w.added));

  return (
    <div className="space-y-6">
      <div className="@container">
        <div className="grid grid-cols-2 gap-3 sm:gap-4 @3xl:grid-cols-4">
          <StatTile
            tone="a"
            icon={<FlameIcon size={20} />}
            value={player.streak}
            label="Güncel seri"
            hint={`En uzun seri: ${s.bestStreak} gün`}
          />
          <StatTile
            tone="d"
            icon={<BoltIcon size={20} />}
            value={player.xp.toLocaleString("tr-TR")}
            label="Toplam XP"
            hint={`Seviye ${player.level} · ${player.title}`}
          />
          <StatTile
            tone="b"
            icon={<CheckIcon size={20} />}
            value={reviewAcc !== null ? `%${reviewAcc}` : "—"}
            label="Tekrar doğruluğu"
            hint={`${s.reviews.total} SM-2 cevabı`}
          />
          <StatTile
            tone="c"
            icon={<TrophyIcon size={20} />}
            value={practiceAcc !== null ? `%${practiceAcc}` : "—"}
            label="Oyun doğruluğu"
            hint={`${s.practice.total} oyun cevabı`}
          />
        </div>
      </div>

      <Card>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[15px] font-bold text-fg">Son 12 hafta</h2>
          <span className="text-xs text-muted">
            {s.activeDayCount} aktif gün
          </span>
        </div>
        <Heatmap days={s.heatmap} />
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-4 text-[15px] font-bold text-fg">
            Haftalık eklenen kelime
          </h2>
          <div className="flex h-40 items-end gap-2.5">
            {s.weeks.map((w, i) => {
              const last = i === s.weeks.length - 1;
              return (
                <div
                  key={w.start.toISOString()}
                  className="group flex h-full flex-1 flex-col items-center justify-end gap-2"
                  title={`${monthShort.format(w.start)} haftası: ${w.added} kelime`}
                >
                  <span className="text-2xs font-bold tabular-nums text-muted">
                    {w.added > 0 ? w.added : ""}
                  </span>
                  <div className="flex w-full max-w-10 flex-1 items-end overflow-hidden rounded-xl bg-hover">
                    <div
                      className={cn(
                        "w-full rounded-xl",
                        last ? "bg-game-a" : "bg-game-a/45",
                      )}
                      style={{ height: `${(w.added / maxWeek) * 100}%` }}
                    />
                  </div>
                  <span
                    className={cn(
                      "text-[10px]",
                      last ? "font-bold text-game-a" : "text-faint",
                    )}
                  >
                    {monthShort.format(w.start)}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>

        <Card>
          <h2 className="mb-4 text-[15px] font-bold text-fg">Oyun rekorları</h2>
          <ul className="grid grid-cols-2 gap-3">
            {GAMES.map((g) => {
              const tone = GAME_TONE[g];
              const info = s.games[g];
              return (
                <li key={g}>
                  <Link
                    href={GAME_INFO[g].href}
                    className="group flex items-center gap-3 rounded-2xl bg-subtle p-3 transition-colors hover:bg-hover"
                  >
                    <span
                      className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white transition-transform group-hover:-rotate-6",
                        tone,
                      )}
                    >
                      <TrophyIcon size={16} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-bold leading-tight text-fg">
                        {GAME_INFO[g].title}
                      </span>
                      <span className="block text-2xs text-muted">
                        {info.best != null
                          ? `Rekor ${info.best.toLocaleString("tr-TR")} · ${info.plays} tur`
                          : g === "quiz" || g === "match"
                            ? "Henüz oynanmadı"
                            : "Sınırsız mod"}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <WordRank
          title="En çok zorlandıkların"
          empty="Henüz “bilemedim” dediğin kelime yok."
          items={s.hardest.map((w) => ({
            id: w.id,
            word: w.word,
            meaning: w.meaning,
            cefr: w.cefr,
            badge: `${w.forgottenCount}× bilinemedi`,
            tone: "bg-game-a/12 text-game-a",
          }))}
        />
        <WordRank
          title="En sık karşılaştıkların"
          empty="PDF okudukça sözlük kelimelerinin görülme sayısı burada birikir."
          items={s.mostSeen.map((w) => ({
            id: w.id,
            word: w.word,
            meaning: w.meaning,
            cefr: w.cefr,
            badge: `${w.seenCount}× görüldü`,
            tone: "bg-game-b/12 text-game-b",
          }))}
        />
      </div>
    </div>
  );
}

function Heatmap({ days }: { days: HeatDay[] }) {
  const max = Math.max(1, ...days.map((d) => d.count));
  const level = (n: number) =>
    n === 0 ? 0 : Math.min(4, Math.ceil((n / max) * 4));
  const shades = [
    "bg-hover",
    "bg-accent/25",
    "bg-accent/50",
    "bg-accent/75",
    "bg-accent",
  ];
  const weeks: HeatDay[][] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  const labels = ["Pzt", "", "Çar", "", "Cum", "", "Paz"];
  return (
    <div className="overflow-x-auto">
      <div className="flex gap-1.5">
        <div className="mr-1 flex flex-col gap-1.5 pt-0.5">
          {labels.map((l, i) => (
            <span key={i} className="h-4 text-[10px] leading-4 text-faint">
              {l}
            </span>
          ))}
        </div>
        {weeks.map((w, wi) => (
          <div key={wi} className="flex flex-col gap-1.5">
            {w.map((d) => (
              <span
                key={d.key}
                className={cn(
                  "h-4 w-4 rounded-[5px] sm:h-[18px] sm:w-[18px]",
                  shades[level(d.count)],
                )}
                title={`${dayLabel.format(d.date)}: ${d.count} etkinlik`}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-1.5 text-[10px] text-faint">
        az
        {shades.map((c) => (
          <span key={c} className={cn("h-3 w-3 rounded-[4px]", c)} />
        ))}
        çok
        <span className="ml-3">Tekrar, oyun cevabı ve yeni kelime toplamı</span>
      </div>
    </div>
  );
}

function WordRank({
  title,
  empty,
  items,
}: {
  title: string;
  empty: string;
  items: {
    id: string;
    word: string;
    meaning: string | null;
    cefr: string | null;
    badge: string;
    tone: string;
  }[];
}) {
  return (
    <Card>
      <h2 className="mb-3 text-[15px] font-bold text-fg">{title}</h2>
      {items.length === 0 ? (
        <p className="text-[13px] text-muted">{empty}</p>
      ) : (
        <ol className="space-y-1">
          {items.map((w, i) => (
            <li key={w.id}>
              <Link
                href={`/vocabulary?word=${w.id}`}
                className="group flex items-center gap-3 rounded-xl p-1.5 transition-colors hover:bg-hover"
              >
                <span className="w-4 text-center text-xs font-black tabular-nums text-faint">
                  {i + 1}
                </span>
                <WordBadge cefr={w.cefr} className="h-8 w-8" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-serif text-[16px] font-semibold text-fg group-hover:text-accent">
                    {w.word}
                  </span>
                  <span className="block truncate text-2xs text-muted">
                    {w.meaning ?? "anlam yok"}
                  </span>
                </span>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2 text-2xs font-bold leading-5",
                    w.tone,
                  )}
                >
                  {w.badge}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
