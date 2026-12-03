import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { buttonClasses } from "@/components/ui/button";
import { GridIcon, ListIcon, SearchIcon, VocabularyIcon } from "@/components/ui/icons";
import { Card, EmptyState, Page, PageHeader, RowsSkeleton, Skeleton } from "@/components/ui/page";
import { Segmented, SegmentedLink } from "@/components/ui/segmented";
import { StatusBadge } from "@/components/ui/status-badge";
import { VocabularySearch } from "@/components/vocabulary/vocabulary-search";
import { WordCardGrid } from "@/components/vocabulary/word-card-grid";
import { WordBadge } from "@/components/vocabulary/word-chip-card";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/format";
import { FILTER_LABELS, parseFilter, VOCABULARY_FILTERS, type VocabularyFilter } from "@/lib/vocabulary";
import {
  ALPHABET,
  LEVELS,
  parseLevel,
  parseLetter,
  parseSort,
  parseView,
  readVocabularyParams,
  vocabularyHref,
  type VocabularyParams,
} from "@/lib/vocabulary-url";
import { getDb } from "@/server/db";
import { DEFAULT_PAGE_SIZE, getFilterCounts, getLetterCounts, searchVocabulary } from "@/server/queries/vocabulary";

export const metadata: Metadata = { title: "Vocabulary" };

export default function VocabularyPage({ searchParams }: PageProps<"/vocabulary">) {
  return (
    <Page width="wide">
      <Suspense fallback={<HeaderSkeleton />}>
        <VocabularyContent searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

function HeaderSkeleton() {
  return (
    <>
      <PageHeader title="Vocabulary" icon={<VocabularyIcon size={22} />} tone="c" actions={<Skeleton className="h-11 w-80" />} />
      <Skeleton className="mb-5 h-10 w-[520px] max-w-full" />
      <RowsSkeleton rows={6} className="[&>*]:h-16" />
    </>
  );
}

/** Filtre çipi renkleri: her filtre kendi anlamının rengini taşır. */
const FILTER_TONE: Record<VocabularyFilter, { on: string; off: string }> = {
  all: { on: "bg-fg text-canvas", off: "bg-elevated text-fg ring-1 ring-line" },
  new: { on: "bg-game-b text-white", off: "bg-game-b/10 text-game-b" },
  learning: { on: "bg-game-d text-[#2a1a00]", off: "bg-game-d/14 text-status-learning" },
  learned: { on: "bg-game-c text-white", off: "bg-game-c/14 text-status-learned" },
  due: { on: "bg-game-a text-white", off: "bg-game-a/12 text-game-a" },
  forgettable: { on: "bg-[#c2185b] text-white", off: "bg-[#c2185b]/10 text-[#c2185b] dark:text-[#ff7aa8]" },
};

async function VocabularyContent({ searchParams }: { searchParams: PageProps<"/vocabulary">["searchParams"] }) {
  const params = readVocabularyParams(await searchParams);
  await connection();
  const db = await getDb();

  const filter = parseFilter(params.filter);
  const letter = parseLetter(params.letter);
  const view = parseView(params.view);
  const sort = parseSort(params.sort);
  const level = parseLevel(params.level);
  const limit = Math.max(DEFAULT_PAGE_SIZE, Number.parseInt(params.limit ?? "", 10) || DEFAULT_PAGE_SIZE);
  const now = new Date();
  const [counts, result, letters] = await Promise.all([
    getFilterCounts(db, now),
    searchVocabulary(db, { query: params.q, filter, limit, now, letter, sort, level }),
    getLetterCounts(db),
  ]);

  const summary =
    counts.all === 0
      ? "Okurken kaydettiğin kelimeler burada kişisel sözlüğüne dönüşür."
      : `${counts.all} kelimelik kişisel sözlüğün · ${counts.learned} öğrenildi${counts.due > 0 ? ` · ${counts.due} tekrar bekliyor` : ""}`;

  return (
    <>
      <PageHeader
        title="Vocabulary"
        icon={<VocabularyIcon size={22} />}
        tone="c"
        description={summary}
        actions={counts.all > 0 ? <VocabularySearch /> : undefined}
      />

      {counts.all === 0 ? (
        <Card>
          <EmptyState
            icon={<VocabularyIcon size={20} />}
            title="Sözlüğün henüz boş"
            description="Bir PDF açıp kelimeye tıkla, ardından S tuşuna bas. Kelime, geçtiği cümle ve sayfayla birlikte buraya eklenir."
            action={
              <Link href="/library" className={buttonClasses("primary", "md")}>
                PDF Library&apos;ye git
              </Link>
            }
          />
        </Card>
      ) : (
        <>
          {/* Filtre çipleri */}
          <div className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Filtreler">
            {VOCABULARY_FILTERS.map((f) => {
              const active = f === filter;
              return (
                <Link
                  key={f}
                  href={vocabularyHref(params, { filter: f, limit: null })}
                  scroll={false}
                  role="tab"
                  aria-selected={active}
                  className={cn(
                    "inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-4 text-[13px] font-bold transition-[transform,background-color] duration-150 hover:-translate-y-0.5",
                    active ? cn(FILTER_TONE[f].on, "shadow-[0_2px_0_0_rgb(0_0_0/0.15)]") : FILTER_TONE[f].off,
                  )}
                >
                  {FILTER_LABELS[f]}
                  <span className={cn("rounded-full px-1.5 text-2xs tabular-nums", active ? "bg-black/15" : "bg-black/5 dark:bg-white/10")}>
                    {counts[f]}
                  </span>
                </Link>
              );
            })}
          </div>

          {/* Seviye (Oxford CEFR) */}
          <div className="-mx-1 mb-4 flex items-center gap-1.5 overflow-x-auto px-1" aria-label="Seviye">
            <span className="mr-1 shrink-0 text-xs font-bold text-muted">Seviye</span>
            {[null, ...LEVELS].map((l) => {
              const active = level === l;
              return (
                <Link
                  key={l ?? "all"}
                  href={vocabularyHref(params, { level: l, limit: null })}
                  scroll={false}
                  aria-current={active ? "true" : undefined}
                  className={cn(
                    "inline-flex h-8 shrink-0 items-center rounded-lg px-3 text-xs font-black transition-colors",
                    active ? "bg-accent text-accent-fg" : "bg-elevated text-muted ring-1 ring-line hover:text-fg",
                  )}
                >
                  {l ? l.toUpperCase() : "Hepsi"}
                </Link>
              );
            })}
          </div>

          {/* Araç çubuğu: A–Z, sıralama, görünüm */}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-elevated p-2 shadow-card ring-1 ring-line">
            <AlphabetStrip params={params} active={letter} counts={letters} />
            <div className="flex shrink-0 items-center gap-2">
              <Segmented label="Sıralama">
                <SegmentedLink href={vocabularyHref(params, { sort: "recent", limit: null })} active={sort === "recent"}>
                  En yeni
                </SegmentedLink>
                <SegmentedLink href={vocabularyHref(params, { sort: "az", limit: null })} active={sort === "az"}>
                  A–Z
                </SegmentedLink>
              </Segmented>
              <Segmented label="Görünüm">
                <SegmentedLink href={vocabularyHref(params, { view: "list" })} active={view === "list"}>
                  <ListIcon size={14} />
                  <span className="sr-only sm:not-sr-only">Liste</span>
                </SegmentedLink>
                <SegmentedLink href={vocabularyHref(params, { view: "cards" })} active={view === "cards"}>
                  <GridIcon size={14} />
                  <span className="sr-only sm:not-sr-only">Kartlar</span>
                </SegmentedLink>
              </Segmented>
            </div>
          </div>

          {result.items.length === 0 ? (
            <Card>
              <EmptyState
                icon={<SearchIcon size={20} />}
                title="Eşleşen kelime yok"
                description={
                  params.q
                    ? `“${params.q}” için ${filter === "all" ? "" : `“${FILTER_LABELS[filter]}” filtresinde `}sonuç bulunamadı.`
                    : letter
                      ? `“${letter.toUpperCase()}” harfiyle başlayan kelime yok${filter === "all" ? "" : ` (“${FILTER_LABELS[filter]}” filtresinde)`}.`
                      : `“${FILTER_LABELS[filter]}” filtresinde kelime yok.`
                }
                action={
                  <Link href={vocabularyHref({}, {})} className={buttonClasses("secondary", "md")}>
                    Filtreleri temizle
                  </Link>
                }
              />
            </Card>
          ) : view === "cards" ? (
            <div className="@container">
              <WordCardGrid
                key={[filter, letter ?? "", params.q ?? "", sort].join(":")}
                items={result.items.map((w) => ({
                  id: w.id,
                  word: w.word,
                  meaning: w.meaning,
                  partOfSpeech: w.partOfSpeech,
                  status: w.status,
                  occurrenceCount: w.occurrenceCount,
                  source: w.firstSeen ? w.firstSeen.filename.replace(/\.pdf$/i, "") + " · s. " + w.firstSeen.pageNumber : null,
                  href: vocabularyHref(params, { word: w.id }),
                  selected: params.word === w.id,
                }))}
              />
              <ListFooter shown={result.items.length} total={result.total} params={params} limit={limit} />
            </div>
          ) : (
            <div className="@container">
              <WordList items={result.items} params={params} grouped={sort === "az"} now={now} />
              <ListFooter shown={result.items.length} total={result.total} params={params} limit={limit} />
            </div>
          )}
        </>
      )}
    </>
  );
}

type ListItem = Awaited<ReturnType<typeof searchVocabulary>>["items"][number];

/** Liste görünümü: kart satırları. A–Z sıralamada sözlük gibi harf başlıklarıyla gruplanır. */
function WordList({ items, params, grouped, now }: { items: ListItem[]; params: VocabularyParams; grouped: boolean; now: Date }) {
  const groups: { key: string; items: ListItem[] }[] = [];
  for (const w of items) {
    const key = grouped ? w.word.charAt(0).toLocaleUpperCase("en-US") || "#" : "";
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(w);
    else groups.push({ key, items: [w] });
  }

  return (
    <div className="space-y-6">
      {groups.map((g) => (
        <section key={g.key || "all"} aria-label={g.key ? `${g.key} harfi` : undefined}>
          {g.key ? (
            <div className="mb-2 flex items-center gap-3">
              <span className="font-serif text-[28px] font-bold leading-none text-accent">{g.key}</span>
              <span className="h-px flex-1 bg-line" />
              <span className="text-2xs font-semibold tabular-nums text-faint">{g.items.length} kelime</span>
            </div>
          ) : null}
          <ul className="space-y-2" role="list">
            {g.items.map((w, i) => {
              const selected = params.word === w.id;
              return (
                <li key={w.id} className="animate-rise-in" style={{ animationDelay: `${Math.min(i, 20) * 18}ms` }}>
                  <Link
                    href={vocabularyHref(params, { word: w.id })}
                    scroll={false}
                    aria-current={selected ? "true" : undefined}
                    className={cn(
                      "group flex items-center gap-4 rounded-2xl bg-elevated px-3 py-2.5 shadow-xs ring-1 transition-[box-shadow,translate,background-color] duration-150 sm:px-4",
                      "hover:-translate-y-px hover:shadow-card",
                      selected ? "ring-2 ring-accent" : "ring-line",
                    )}
                  >
                    <WordBadge cefr={w.cefr} />
                    <div className="min-w-0 flex-1 @2xl:grid @2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] @2xl:items-center @2xl:gap-4">
                      <div className="flex min-w-0 items-baseline gap-2">
                        <span className="truncate font-serif text-[19px] font-semibold text-fg group-hover:text-accent">{w.word}</span>
                        {w.partOfSpeech ? (
                          <span className="hidden shrink-0 rounded-md bg-subtle px-1.5 text-2xs font-medium text-muted @xl:inline">
                            {w.partOfSpeech}
                          </span>
                        ) : null}
                      </div>
                      <div className={cn("truncate text-[13px]", w.meaning ? "text-muted" : "italic text-faint")}>
                        {w.meaning ?? "anlam yok"}
                      </div>
                    </div>
                    <div className="hidden w-44 min-w-0 shrink-0 text-right @4xl:block">
                      <div className="truncate text-xs text-muted" title={w.firstSeen?.filename}>
                        {w.firstSeen ? `${w.firstSeen.filename.replace(/\.pdf$/i, "")} · s. ${w.firstSeen.pageNumber}` : w.cefr ? "Oxford 3000" : "—"}
                      </div>
                      <div className="text-2xs text-faint">{formatRelative(w.createdAt, now)}</div>
                    </div>
                    <span
                      className="hidden h-7 min-w-7 shrink-0 items-center justify-center rounded-lg bg-subtle px-1.5 text-2xs font-bold tabular-nums text-muted @3xl:inline-flex"
                      title={`PDF'lerde ${w.seenCount} kez görüldü`}
                    >
                      {w.seenCount}×
                    </span>
                    <StatusBadge status={w.status} className="shrink-0" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

function ListFooter({ shown, total, params, limit }: { shown: number; total: number; params: VocabularyParams; limit: number }) {
  return (
    <div className="mt-6 flex items-center justify-between text-xs text-faint">
      <span className="tabular-nums">
        {shown} / {total} kelime gösteriliyor
      </span>
      {total > shown ? (
        <Link
          href={vocabularyHref(params, { limit: String(limit + DEFAULT_PAGE_SIZE) })}
          scroll={false}
          className={buttonClasses("secondary", "md")}
        >
          Daha fazla göster
        </Link>
      ) : null}
    </div>
  );
}

/** Sözlük gibi A–Z harf şeridi: kelimesi olmayan harfler pasif. */
function AlphabetStrip({ params, active, counts }: { params: VocabularyParams; active: string | null; counts: Record<string, number> }) {
  return (
    <nav aria-label="Baş harfe göre" className="flex min-w-0 basis-full gap-0.5 overflow-x-auto lg:basis-0 lg:flex-1">
      <Link
        href={vocabularyHref(params, { letter: null, limit: null })}
        scroll={false}
        aria-current={active === null ? "true" : undefined}
        className={cn(
          "flex h-8 shrink-0 items-center rounded-lg px-2.5 text-xs font-bold transition-colors",
          active === null ? "bg-accent text-accent-fg" : "text-muted hover:bg-hover hover:text-fg",
        )}
      >
        A–Z
      </Link>
      {ALPHABET.map((l) => {
        const n = counts[l] ?? 0;
        const isActive = active === l;
        if (n === 0) {
          return (
            <span key={l} className="flex h-8 w-6 shrink-0 items-center justify-center font-serif text-[14px] text-faint/40" aria-hidden="true">
              {l.toUpperCase()}
            </span>
          );
        }
        return (
          <Link
            key={l}
            href={vocabularyHref(params, { letter: isActive ? null : l, limit: null })}
            scroll={false}
            aria-current={isActive ? "true" : undefined}
            title={`${l.toUpperCase()} · ${n} kelime`}
            className={cn(
              "relative flex h-8 w-7 shrink-0 items-center justify-center rounded-lg font-serif text-[15px] font-bold transition-[background-color,color,translate] duration-150 hover:-translate-y-0.5",
              isActive ? "bg-accent text-accent-fg" : "text-fg hover:bg-hover",
            )}
          >
            {l.toUpperCase()}
            <span className={cn("absolute bottom-0.5 h-1 w-1 rounded-full", isActive ? "bg-white/70" : "bg-accent/60")} />
          </Link>
        );
      })}
    </nav>
  );
}
