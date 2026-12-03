import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { StudyLauncher, type ModeAvailability } from "@/components/learning/study-launcher";
import { buttonClasses } from "@/components/ui/button";
import { CheckIcon, LearningIcon } from "@/components/ui/icons";
import { EmptyState, Metric, Page, PageHeader, ProgressBar, Section, Skeleton } from "@/components/ui/page";
import { StatusBadge } from "@/components/ui/status-badge";
import { CHOICE_COUNT, formatInterval, NEW_WORDS_PER_DAY, SESSION_MAX_CARDS } from "@/lib/learning";
import { getDb } from "@/server/db";
import { getDueWords, getLearningOverview } from "@/server/queries/learning";
import { getPlayerStats, getPracticeCounts } from "@/server/services/practice-service";
import { FillMeaningsBanner } from "@/components/games/fill-meanings-banner";
import { GameTile, PlayerCard } from "@/components/games/hub";
import { FillExamplesBanner } from "@/components/games/fill-examples-banner";
import { countSentenceCards } from "@/server/services/sentence-service";
import { MATCH_MIN_WORDS, QUIZ_MIN_WORDS } from "@/lib/games";

export const metadata: Metadata = { title: "Learning" };

export default function LearningPage() {
  return (
    <Page>
      <PageHeader
        title="Oyunlar & Tekrar"
        icon={<LearningIcon size={22} />}
        tone="d"
        description="Oyunlarla pratik yap, XP topla, seriyi koru. Planlı tekrar için aşağıdaki SM-2 bölümünü kullan."
      />
      <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
        <LearningOverview />
      </Suspense>
    </Page>
  );
}

const DAY_MS = 86_400_000;
const daysUntil = (date: Date, now: Date) => Math.max(0, Math.ceil((date.getTime() - now.getTime()) / DAY_MS));

async function LearningOverview() {
  await connection();
  const db = await getDb();
  const now = new Date();
  const [o, dueWords, practice, player, sentenceCount] = await Promise.all([
    getLearningOverview(db, now),
    getDueWords(db, now, 12),
    getPracticeCounts(db),
    getPlayerStats(db, now),
    countSentenceCards(db),
  ]);

  if (o.total === 0) {
    return (
      <EmptyState
        icon={<LearningIcon size={18} />}
        title="Çalışılacak kelime yok"
        description="PDF okurken kelime kaydettiğinde, burada aralıklı tekrar ile çalışmaya başlayabilirsin."
        action={
          <Link href="/library" className={buttonClasses("primary", "md")}>
            PDF Library&apos;ye git
          </Link>
        }
      />
    );
  }

  const planned = Math.min(SESSION_MAX_CARDS, o.due + o.newToday);
  const testablePlanned = Math.min(SESSION_MAX_CARDS, o.testable.due + o.testable.newToday);
  const poolTooSmall = o.meaningPool < CHOICE_COUNT;
  const missingMeaning = planned - testablePlanned;
  const testAvailability = {
    cards: testablePlanned,
    blockedReason: poolTooSmall
      ? `Çoktan seçmeli test için en az ${CHOICE_COUNT} kelimenin Türkçe anlamı girilmiş olmalı (şu an ${o.meaningPool}).`
      : null,
    note: missingMeaning > 0 ? `${missingMeaning} kelime anlamı girilmediği için bu modda yok.` : null,
  };
  const availability: ModeAvailability = {
    flashcard: { cards: planned, blockedReason: null, note: null },
    "en-tr": testAvailability,
    "tr-en": testAvailability,
  };
  const doneToday = o.reviewedToday;
  const accuracy = o.reviewedToday > 0 ? Math.round((o.correctToday / o.reviewedToday) * 100) : null;

  return (
    <div className="space-y-10">
      <PlayerCard stats={player} />

      {/* Oyunlar: sınırsız pratik, SM-2 planından bağımsız */}
      <Section title="Oyunlar">
        <div className="space-y-4">
          {practice.missingMeaning > 0 ? <FillMeaningsBanner missing={practice.missingMeaning} /> : null}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <GameTile game="flip" index={0} count={practice.all} countLabel="kelime" best={null} />
            <GameTile
              game="quiz"
              index={1}
              count={practice.withMeaning}
              countLabel="anlamlı kelime"
              best={player.bestScores.quiz}
              disabledReason={
                practice.withMeaning < QUIZ_MIN_WORDS ? `En az ${QUIZ_MIN_WORDS} anlamlı kelime gerekli` : null
              }
            />
            <GameTile
              game="match"
              index={2}
              count={practice.withMeaning}
              countLabel="anlamlı kelime"
              best={player.bestScores.match}
              disabledReason={
                practice.withMeaning < MATCH_MIN_WORDS ? `En az ${MATCH_MIN_WORDS} anlamlı kelime gerekli` : null
              }
            />
            <GameTile
              game="forgettable"
              index={3}
              count={practice.forgettable}
              countLabel="bilemediğin kelime"
              best={null}
              disabledReason={practice.forgettable === 0 ? "Henüz bilemediğin kelime yok" : null}
            />
          </div>

          <h3 className="pt-4 text-[15px] font-bold text-fg">Yazma ve cümle oyunları</h3>
          {sentenceCount < 12 ? <FillExamplesBanner have={sentenceCount} need={12} /> : null}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <GameTile
              game="spell"
              index={4}
              count={practice.withMeaning}
              countLabel="anlamlı kelime"
              best={player.bestScores.spell}
              disabledReason={practice.withMeaning < 4 ? "En az 4 anlamlı kelime gerekli" : null}
            />
            <GameTile
              game="cloze"
              index={5}
              count={sentenceCount}
              countLabel="cümleli kelime"
              best={player.bestScores.cloze}
              disabledReason={sentenceCount < 4 ? "Önce örnek cümle getir (en az 4)" : null}
            />
            <GameTile
              game="builder"
              index={6}
              count={sentenceCount}
              countLabel="cümle"
              best={player.bestScores.builder}
              disabledReason={sentenceCount < 3 ? "Önce örnek cümle getir (en az 3)" : null}
            />
          </div>
        </div>
      </Section>

      <h2 className="mb-3! text-sm font-medium text-fg">Aralıklı tekrar (SM-2)</h2>
      {/* Bugün */}
      <section aria-label="Bugün" className="grid gap-8 rounded-xl bg-subtle p-6 md:grid-cols-[1fr_320px] md:p-7">
        {planned > 0 ? (
          <div className="flex flex-col">
            <div className="text-xs font-medium text-muted">Bugün</div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-display font-semibold tabular-nums text-fg">{planned}</span>
              <span className="text-lg text-muted">kart hazır</span>
            </div>
            <p className="mt-1 text-[13px] text-muted">
              {o.due} tekrar · {o.newToday} yeni kelime
              <span className="text-faint"> (günde en fazla {NEW_WORDS_PER_DAY} yeni)</span>
            </p>
            <div className="mt-auto pt-6">
              <div className="mb-1.5 flex justify-between text-xs text-muted">
                <span>Bugünkü ilerleme</span>
                <span className="tabular-nums">
                  {doneToday} / {doneToday + planned}
                  {accuracy !== null ? ` · %${accuracy} doğru` : ""}
                </span>
              </div>
              <ProgressBar value={doneToday} max={doneToday + planned} label="Bugünkü ilerleme" />
            </div>
          </div>
        ) : (
          <div className="flex flex-col">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-status-learned/12 text-status-learned">
              <CheckIcon size={18} />
            </div>
            <h2 className="mt-3 text-lg font-semibold text-fg">Bugünlük tamam</h2>
            <p className="mt-1 text-[13px] text-muted">
              {doneToday > 0 ? `Bugün ${doneToday} kart çalıştın${accuracy !== null ? `, %${accuracy} doğru` : ""}. ` : ""}
              {o.nextReviewAt ? `Sıradaki tekrar ${formatInterval(daysUntil(o.nextReviewAt, now))}.` : "Yeni kelime kaydettikçe sıraya eklenir."}
            </p>
          </div>
        )}
        <StudyLauncher availability={availability} />
      </section>

      <div className="flex flex-wrap gap-x-12 gap-y-6">
        <Metric label="Tekrar zamanı gelen" value={o.due} tone={o.due > 0 ? "due" : undefined} />
        <Metric label="Hiç çalışılmamış" value={o.newAvailable} />
        <Metric label="Öğrenildi" value={o.learned} tone="learned" hint={`${o.total} kelimeden`} />
      </div>

      <Section
        title="Tekrar sırası"
        action={
          dueWords.length > 0 ? (
            <Link href="/vocabulary?filter=due" className="text-xs font-medium text-muted hover:text-fg">
              Tümünü gör
            </Link>
          ) : undefined
        }
      >
        {dueWords.length === 0 ? (
          <p className="text-[13px] text-muted">
            Tekrar zamanı gelmiş kelime yok.
            {o.newToday > 0 ? ` Bugün başlayabileceğin ${o.newToday} yeni kelime var.` : ""}
          </p>
        ) : (
          <ul className="-mx-3">
            {dueWords.map((w) => (
              <li key={w.id}>
                <Link
                  href={`/vocabulary?word=${w.id}`}
                  className="flex h-11 items-center justify-between gap-4 rounded-md px-3 transition-colors hover:bg-hover"
                >
                  <span className="flex min-w-0 items-baseline gap-3">
                    <span className="truncate font-serif text-[16px] font-medium text-fg">{w.word}</span>
                    <span className="truncate text-[13px] text-muted">{w.meaning ?? ""}</span>
                  </span>
                  <StatusBadge status={w.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
