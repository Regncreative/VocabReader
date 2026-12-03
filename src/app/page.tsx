import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { WordOfTheDay } from "@/components/games/word-of-the-day";
import { buttonClasses } from "@/components/ui/button";
import {
  ArrowRightIcon,
  BoltIcon,
  CheckIcon,
  FileTextIcon,
  FlameIcon,
  PlusIcon,
  SparkleIcon,
  TrophyIcon,
  VocabularyIcon,
} from "@/components/ui/icons";
import {
  Card,
  EmptyState,
  Page,
  Section,
  Skeleton,
  StatTile,
} from "@/components/ui/page";
import { WordChipCard } from "@/components/vocabulary/word-chip-card";
import { cn } from "@/lib/cn";
import { formatDate, formatRelative } from "@/lib/format";
import { DAILY_XP_GOAL, GAME_INFO, type GameId } from "@/lib/gamification";
import { formatInterval, SESSION_MAX_CARDS } from "@/lib/learning";
import { getDb } from "@/server/db";
import {
  getLibrarySummary,
  getWeeklyActivity,
  getWordOfTheDay,
  type DayActivity,
} from "@/server/queries/dashboard";
import {
  buildSessionQueue,
  getLearningOverview,
} from "@/server/queries/learning";
import { getLastOpenedPdf, getRecentWords } from "@/server/queries/overview";
import {
  getPlayerStats,
  type PlayerStats,
} from "@/server/services/practice-service";

/**
 * Dashboard: bugünün hedefi (kahraman alanı), sayılar, son kaydedilen kelimeler, okumaya devam,
 * günün kelimesi, hızlı oyun, haftalık aktivite ve kelime hazinesinin durumu. Tüm sayılar DB'den.
 */
export default function DashboardPage() {
  return (
    <Page width="wide">
      <Suspense fallback={<DashboardSkeleton />}>
        <Dashboard />
      </Suspense>
    </Page>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-8">
      <Skeleton className="h-56 rounded-[28px]" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-20 rounded-[18px]" />
        ))}
      </div>
      <Skeleton className="h-44 rounded-[18px]" />
    </div>
  );
}

const DAY_MS = 86_400_000;
const longDate = new Intl.DateTimeFormat("tr-TR", {
  weekday: "long",
  day: "numeric",
  month: "long",
});
const shortDay = new Intl.DateTimeFormat("tr-TR", { weekday: "short" });

function greeting(hour: number) {
  if (hour < 5) return "İyi geceler";
  if (hour < 12) return "Günaydın";
  if (hour < 18) return "İyi günler";
  return "İyi akşamlar";
}

async function Dashboard() {
  await connection();
  const db = await getDb();
  const now = new Date();
  const [o, lastPdf, library, week, queue, player, wotd, recent] =
    await Promise.all([
      getLearningOverview(db, now),
      getLastOpenedPdf(db),
      getLibrarySummary(db),
      getWeeklyActivity(db, now),
      buildSessionQueue(db, "flashcard", now),
      getPlayerStats(db, now),
      getWordOfTheDay(db, now),
      getRecentWords(db, 10),
    ]);
  const upNext = queue.slice(0, 5);

  const remaining = Math.min(SESSION_MAX_CARDS, o.due + o.newToday);
  const done = o.reviewedToday;
  const goal = done + remaining;
  const accuracy = done > 0 ? Math.round((o.correctToday / done) * 100) : null;
  const firstRun = library.total === 0 && library.pdfs === 0;
  const addedThisWeek = week.reduce((s, d) => s + d.added, 0);
  const addedToday = week[week.length - 1]?.added ?? 0;

  const subtitle = firstRun
    ? "Başlamak için bir PDF ekle ve okurken kelime kaydet."
    : remaining > 0
      ? `Bugün ${remaining} kart seni bekliyor. Hadi seriyi sürdürelim!`
      : done > 0
        ? "Bugünkü tekrarların tamam. Bir oyunla pekiştirmeye ne dersin?"
        : "Bugün tekrar zamanı gelen kart yok. Okumaya devam et ya da oyna.";

  if (firstRun) {
    return (
      <div className="space-y-8">
        <Hero
          now={now}
          subtitle={subtitle}
          player={player}
          goalDone={0}
          goalTotal={0}
          accuracy={null}
          remaining={0}
          lastPdfId={null}
        />
        <Card>
          <EmptyState
            icon={<FileTextIcon size={20} />}
            title="Kütüphanen boş"
            description="Okumak istediğin İngilizce bir PDF ekle. Bilmediğin kelimeleri seçip kaydettikçe kişisel sözlüğün ve oyunların dolacak."
            action={
              <Link href="/library" className={buttonClasses("primary", "md")}>
                PDF ekle
              </Link>
            }
            className="py-10"
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-9">
      <Hero
        now={now}
        subtitle={subtitle}
        player={player}
        goalDone={done}
        goalTotal={goal}
        accuracy={accuracy}
        remaining={remaining}
        lastPdfId={lastPdf?.id ?? null}
      />

      <div className="@container">
        <div className="grid grid-cols-2 gap-3 sm:gap-4 @3xl:grid-cols-4">
          <StatTile
            tone="b"
            icon={<VocabularyIcon size={20} />}
            value={library.total}
            label="Kelime"
            hint={`${library.pdfs} PDF · ${library.occurrences} karşılaşma`}
          />
          <StatTile
            tone="a"
            icon={<PlusIcon size={20} />}
            value={addedThisWeek}
            label="Bu hafta eklendi"
            hint={addedToday > 0 ? `bugün +${addedToday}` : "bugün henüz yok"}
          />
          <StatTile
            tone="c"
            icon={<CheckIcon size={20} />}
            value={library.LEARNED}
            label="Öğrenildi"
            hint={`${library.LEARNING} kelime öğreniliyor`}
          />
          <StatTile
            tone="d"
            icon={<TrophyIcon size={20} />}
            value={player.xp.toLocaleString("tr-TR")}
            label="Toplam XP"
            hint={`Seviye ${player.level} · ${player.title}`}
          />
        </div>
      </div>

      {/* Son kaydedilenler */}
      <Section
        title="Son kaydedilenler"
        action={
          <Link
            href="/vocabulary?view=cards"
            className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
          >
            Tümünü gör <ArrowRightIcon size={12} />
          </Link>
        }
      >
        {recent.length === 0 ? (
          <Card>
            <EmptyState
              inline
              title="Henüz kelime yok"
              description="PDF okurken bir kelimeye tıkla ve S tuşuna bas."
            />
          </Card>
        ) : (
          <div className="-mx-6 overflow-x-auto px-6 pb-3 md:-mx-10 md:px-10">
            <div className="flex w-max gap-3.5">
              {recent.map((w, i) => (
                <WordChipCard
                  key={w.id}
                  index={i}
                  className="w-56 shrink-0"
                  w={{
                    id: w.id,
                    word: w.word,
                    meaning: w.meaning,
                    partOfSpeech: w.partOfSpeech,
                    status: w.status,
                    seen: w._count.occurrences,
                    when: formatRelative(w.createdAt, now),
                    source: w.occurrences[0]
                      ? `${w.occurrences[0].pdfDocument.filename.replace(/\.pdf$/i, "")} · s. ${w.occurrences[0].pageNumber}`
                      : null,
                  }}
                />
              ))}
            </div>
          </div>
        )}
      </Section>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,270px),1fr))] gap-5">
        <ContinueReading pdf={lastPdf} />
        {wotd ? (
          <WordOfTheDay word={wotd} />
        ) : (
          <Card className="flex items-center justify-center text-[13px] text-muted">
            Günün kelimesi için önce kelime kaydet.
          </Card>
        )}
        <QuickPlay best={player.bestScores} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[15px] font-bold text-fg">Son 7 gün</h2>
            <Legend />
          </div>
          <WeekActivity days={week} />
        </Card>
        <Card className="flex flex-col">
          <h2 className="mb-4 text-[15px] font-bold text-fg">Kelime hazinen</h2>
          <MasteryDonut
            newCount={library.NEW}
            learning={library.LEARNING}
            learned={library.LEARNED}
          />
          <div className="mt-5 border-t border-line pt-4">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-bold text-muted">Sıradaki kartlar</h3>
              {upNext.length > 0 ? (
                <Link
                  href="/learning"
                  className="text-xs font-semibold text-accent hover:underline"
                >
                  Çalış
                </Link>
              ) : null}
            </div>
            {upNext.length === 0 ? (
              <p className="text-[13px] text-muted">
                {o.nextReviewAt
                  ? `Sıradaki tekrar ${formatInterval(Math.max(1, Math.ceil((o.nextReviewAt.getTime() - now.getTime()) / DAY_MS)))}.`
                  : "Bugün sırada kart yok."}
              </p>
            ) : (
              <ul className="-mx-2">
                {upNext.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/vocabulary?word=${c.id}`}
                      className="flex h-9 items-center justify-between gap-3 rounded-lg px-2 transition-colors hover:bg-hover"
                    >
                      <span className="flex min-w-0 items-baseline gap-2.5">
                        <span className="truncate font-serif text-[16px] font-semibold text-fg">
                          {c.word}
                        </span>
                        <span className="truncate text-[13px] text-muted">
                          {c.meaning ?? ""}
                        </span>
                      </span>
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-2 text-2xs font-bold leading-5",
                          c.isNew
                            ? "bg-game-b/12 text-game-b"
                            : "bg-game-a/12 text-game-a",
                        )}
                      >
                        {c.isNew ? "yeni" : "tekrar"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

function Hero({
  now,
  subtitle,
  player,
  goalDone,
  goalTotal,
  accuracy,
  remaining,
  lastPdfId,
}: {
  now: Date;
  subtitle: string;
  player: PlayerStats;
  goalDone: number;
  goalTotal: number;
  accuracy: number | null;
  remaining: number;
  lastPdfId: string | null;
}) {
  const xpGoal = Math.min(1, player.xpToday / DAILY_XP_GOAL);
  const r = 46;
  const c = 2 * Math.PI * r;
  return (
    <section
      aria-label="Bugün"
      className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#2a1d6e] via-[#4b2fd6] to-[#7c5cff] p-6 text-white shadow-card sm:p-8"
    >
      {/* dekoratif renk lekeleri ve harf kartları */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <span className="absolute -right-6 -top-8 h-44 w-44 rounded-full bg-game-a/30 blur-2xl" />
        <span className="absolute bottom-[-60px] left-1/3 h-40 w-40 rounded-full bg-game-c/25 blur-2xl" />
        <span className="absolute right-[40%] top-6 hidden rotate-12 rounded-xl bg-white/10 px-3 py-1.5 font-serif text-2xl font-semibold text-white/50 xl:block">
          Aa
        </span>
        <span className="absolute bottom-6 right-[46%] hidden -rotate-6 rounded-xl bg-white/10 px-2.5 py-1 font-serif text-lg font-semibold text-white/40 xl:block">
          ç
        </span>
      </div>

      <div className="relative flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
        <div className="max-w-lg">
          <div className="text-xs font-semibold capitalize text-white/70">
            {longDate.format(now)}
          </div>
          <h1 className="mt-1 text-[34px] font-extrabold leading-tight tracking-tight">
            {greeting(now.getHours())} 👋
          </h1>
          <p className="mt-2 text-[15px] text-white/85">{subtitle}</p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <Link
              href="/learning"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-white px-5 text-sm font-bold text-[#2a1d6e] shadow-[0_3px_0_0_rgb(0_0_0/0.2)] transition-transform hover:-translate-y-0.5"
            >
              <BoltIcon size={15} />{" "}
              {remaining > 0 ? "Çalışmaya başla" : "Oyun oyna"}
            </Link>
            {lastPdfId ? (
              <Link
                href={`/reader/${lastPdfId}`}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-white/15 px-5 text-sm font-bold text-white ring-1 ring-white/25 transition-colors hover:bg-white/25"
              >
                Okumaya devam et <ArrowRightIcon size={14} />
              </Link>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-5">
          <div
            className="relative h-[116px] w-[116px] shrink-0"
            title="Günlük XP hedefi"
          >
            <svg
              viewBox="0 0 116 116"
              className="h-full w-full -rotate-90"
              aria-hidden="true"
            >
              <circle
                cx="58"
                cy="58"
                r={r}
                fill="none"
                stroke="rgb(255 255 255 / 0.15)"
                strokeWidth="11"
              />
              <circle
                cx="58"
                cy="58"
                r={r}
                fill="none"
                stroke={xpGoal >= 1 ? "var(--game-c)" : "var(--game-d)"}
                strokeWidth="11"
                strokeLinecap="round"
                strokeDasharray={c}
                strokeDashoffset={c * (1 - xpGoal)}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[26px] font-black leading-none tabular-nums">
                {player.xpToday}
              </span>
              <span className="mt-1 text-2xs font-semibold text-white/70">
                / {DAILY_XP_GOAL} XP
              </span>
            </div>
          </div>
          <ul className="space-y-2 text-[13px]">
            <li className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-game-a text-white">
                <FlameIcon size={16} />
              </span>
              <span>
                <b className="tabular-nums">{player.streak}</b> gün seri
              </span>
            </li>
            <li className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 text-white">
                <CheckIcon size={16} />
              </span>
              <span>
                {goalTotal > 0 ? (
                  <>
                    <b className="tabular-nums">
                      {goalDone}/{goalTotal}
                    </b>{" "}
                    kart{accuracy !== null ? ` · %${accuracy}` : ""}
                  </>
                ) : (
                  "Tekrar yok"
                )}
              </span>
            </li>
            <li className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-game-d text-[#2a1a00]">
                <SparkleIcon size={16} />
              </span>
              <span>
                Seviye <b>{player.level}</b>
              </span>
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}

function ContinueReading({
  pdf,
}: {
  pdf: Awaited<ReturnType<typeof getLastOpenedPdf>>;
}) {
  if (!pdf) {
    return (
      <Card className="flex flex-col">
        <div className="text-xs font-bold text-muted">Okumaya devam et</div>
        <p className="mt-3 text-[13px] text-muted">Henüz bir PDF açmadın.</p>
        <div className="mt-auto pt-6">
          <Link href="/library" className={buttonClasses("secondary", "md")}>
            PDF Library
          </Link>
        </div>
      </Card>
    );
  }
  const name = pdf.filename.replace(/\.pdf$/i, "");
  const pct = Math.round(
    (pdf.lastReadPage / Math.max(1, pdf.totalPages)) * 100,
  );
  return (
    <Link
      href={`/reader/${pdf.id}`}
      className="group relative flex min-h-[208px] flex-col overflow-hidden rounded-[20px] bg-elevated p-5 shadow-card ring-1 ring-line transition-[translate,box-shadow] hover:-translate-y-1 hover:shadow-popover sm:p-6"
    >
      <div className="text-xs font-bold text-muted">Okumaya devam et</div>
      <div className="mt-4 flex gap-4">
        <div className="relative flex h-24 w-[72px] shrink-0 flex-col justify-end overflow-hidden rounded-lg bg-gradient-to-br from-game-a to-game-b shadow-[0_8px_18px_-8px_rgb(40_20_120/0.6)] transition-transform duration-300 group-hover:-rotate-3">
          <span className="absolute inset-y-0 left-1.5 w-px bg-white/30" />
          <span className="line-clamp-3 px-2 pb-2 font-serif text-[11px] font-semibold leading-tight text-white">
            {name}
          </span>
        </div>
        <div className="min-w-0">
          <h2 className="line-clamp-2 font-serif text-[20px] font-semibold leading-6 text-fg">
            {name}
          </h2>
          <p className="mt-1 text-xs text-muted">
            Sayfa {pdf.lastReadPage} / {pdf.totalPages}
            {pdf.lastOpenedAt ? ` · ${formatDate(pdf.lastOpenedAt)}` : ""}
          </p>
        </div>
      </div>
      <div className="mt-auto pt-5">
        <div className="mb-1.5 flex justify-between text-2xs font-semibold text-faint">
          <span>İlerleme</span>
          <span className="tabular-nums">%{pct}</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-hover">
          <div
            className="h-full rounded-full bg-gradient-to-r from-game-a to-game-b"
            style={{ width: `${Math.max(3, pct)}%` }}
          />
        </div>
      </div>
    </Link>
  );
}

const QUICK: { game: GameId; tone: string }[] = [
  { game: "flip", tone: "bg-game-b" },
  { game: "quiz", tone: "bg-game-d" },
  { game: "match", tone: "bg-game-c" },
];

function QuickPlay({ best }: { best: Record<GameId, number | null> }) {
  return (
    <Card className="flex flex-col">
      <div className="flex items-center justify-between">
        <div className="text-xs font-bold text-muted">Hızlı oyun</div>
        <Link
          href="/learning"
          className="text-xs font-semibold text-accent hover:underline"
        >
          Tüm oyunlar
        </Link>
      </div>
      <ul className="mt-3 flex flex-1 flex-col justify-between gap-2">
        {QUICK.map(({ game, tone }) => {
          const record = best[game];
          return (
            <li key={game}>
              <Link
                href={GAME_INFO[game].href}
                className="group flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-hover"
              >
                <span
                  className={cn(
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-[0_3px_0_0_rgb(0_0_0/0.15)] transition-transform group-hover:-rotate-6",
                    tone,
                  )}
                >
                  <BoltIcon size={16} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-bold text-fg">
                    {GAME_INFO[game].title}
                  </span>
                  <span className="block text-2xs text-muted">
                    {GAME_INFO[game].tagline}
                    {record != null
                      ? ` · rekor ${record.toLocaleString("tr-TR")}`
                      : ""}
                  </span>
                </span>
                <ArrowRightIcon
                  size={14}
                  className="text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function Legend() {
  const items = [
    { label: "Tekrar", cls: "bg-game-b" },
    { label: "Oyun", cls: "bg-game-d" },
    { label: "Yeni kelime", cls: "bg-game-c" },
  ];
  return (
    <div className="flex gap-3 text-2xs font-medium text-muted">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span className={cn("h-2 w-2 rounded-full", i.cls)} /> {i.label}
        </span>
      ))}
    </div>
  );
}

function WeekActivity({ days }: { days: DayActivity[] }) {
  const max = Math.max(1, ...days.map((d) => d.reviews + d.games + d.added));
  const totals = days.reduce(
    (s, d) => ({
      reviews: s.reviews + d.reviews,
      games: s.games + d.games,
      added: s.added + d.added,
    }),
    { reviews: 0, games: 0, added: 0 },
  );
  const activeDays = days.filter(
    (d) => d.reviews + d.games + d.added > 0,
  ).length;
  return (
    <div>
      <div className="flex h-40 items-end gap-2 sm:gap-3">
        {days.map((d, i) => {
          const isToday = i === days.length - 1;
          const total = d.reviews + d.games + d.added;
          const seg = (n: number) => `${(n / max) * 100}%`;
          return (
            <div
              key={d.date.toISOString()}
              className="group flex h-full flex-1 flex-col items-center justify-end gap-2"
              title={`${longDate.format(d.date)}: ${d.reviews} tekrar, ${d.games} oyun cevabı, ${d.added} yeni kelime`}
            >
              <span className="text-2xs font-bold tabular-nums text-faint opacity-0 transition-opacity group-hover:opacity-100">
                {total}
              </span>
              <div className="flex w-full max-w-10 flex-1 flex-col justify-end overflow-hidden rounded-xl bg-hover">
                {total > 0 ? (
                  <>
                    <div
                      className="w-full bg-game-c"
                      style={{ height: seg(d.added) }}
                    />
                    <div
                      className="w-full bg-game-d"
                      style={{ height: seg(d.games) }}
                    />
                    <div
                      className="w-full bg-game-b"
                      style={{ height: seg(d.reviews) }}
                    />
                  </>
                ) : null}
              </div>
              <span
                className={cn(
                  "text-2xs capitalize",
                  isToday ? "font-bold text-accent" : "text-faint",
                )}
              >
                {shortDay.format(d.date).replace(".", "")}
              </span>
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-xs text-muted">
        {activeDays > 0
          ? `${activeDays}/7 gün aktif · ${totals.reviews} tekrar · ${totals.games} oyun cevabı · ${totals.added} yeni kelime`
          : "Bu hafta henüz aktivite yok."}
      </p>
    </div>
  );
}

function MasteryDonut({
  newCount,
  learning,
  learned,
}: {
  newCount: number;
  learning: number;
  learned: number;
}) {
  const total = newCount + learning + learned;
  const segments = [
    {
      label: "Yeni",
      value: newCount,
      color: "var(--game-b)",
      dot: "bg-game-b",
    },
    {
      label: "Öğreniliyor",
      value: learning,
      color: "var(--game-d)",
      dot: "bg-game-d",
    },
    {
      label: "Öğrenildi",
      value: learned,
      color: "var(--game-c)",
      dot: "bg-game-c",
    },
  ];
  const r = 38;
  const c = 2 * Math.PI * r;
  const arcs = segments.reduce<
    { label: string; color: string; len: number; offset: number }[]
  >((acc, s) => {
    const offset = acc.reduce((sum, a) => sum + a.len, 0);
    const len = total > 0 ? (s.value / total) * c : 0;
    return [...acc, { label: s.label, color: s.color, len, offset }];
  }, []);
  return (
    <div className="flex items-center gap-6">
      <div className="relative h-[104px] w-[104px] shrink-0">
        <svg
          viewBox="0 0 100 100"
          className="h-full w-full -rotate-90"
          role="img"
          aria-label={`Yeni ${newCount}, öğreniliyor ${learning}, öğrenildi ${learned}`}
        >
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke="var(--hover)"
            strokeWidth="13"
          />
          {arcs.map((a) =>
            a.len > 0 ? (
              <circle
                key={a.label}
                cx="50"
                cy="50"
                r={r}
                fill="none"
                stroke={a.color}
                strokeWidth="13"
                strokeDasharray={`${a.len} ${c - a.len}`}
                strokeDashoffset={-a.offset}
              />
            ) : null,
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[24px] font-black leading-none tabular-nums text-fg">
            {total}
          </span>
          <span className="mt-0.5 text-2xs font-semibold text-faint">
            kelime
          </span>
        </div>
      </div>
      <ul className="space-y-2 text-[13px]">
        {segments.map((s) => (
          <li key={s.label} className="flex items-center gap-2">
            <span className={cn("h-2.5 w-2.5 rounded-full", s.dot)} />
            <span className="text-muted">{s.label}</span>
            <b className="tabular-nums text-fg">{s.value}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
