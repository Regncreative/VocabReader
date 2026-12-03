import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { NotEnoughWords } from "@/components/games/game-page";
import { QuizGame } from "@/components/games/quiz-game";
import { Page, Skeleton } from "@/components/ui/page";
import { QUIZ_MIN_WORDS } from "@/lib/games";
import { getDb } from "@/server/db";
import { getPracticeCounts, getPracticeDeck } from "@/server/services/practice-service";

export const metadata: Metadata = { title: "Hızlı Quiz" };

export default function GamePage() {
  return (
    <Suspense
      fallback={
        <Page width="narrow">
          <Skeleton className="h-80" />
        </Page>
      }
    >
      <Loader />
    </Suspense>
  );
}

async function Loader() {
  await connection();
  const db = await getDb();
  const [cards, counts, best] = await Promise.all([
    getPracticeDeck(db, "quiz"),
    getPracticeCounts(db),
    db.gameScore.findFirst({ where: { game: "quiz" }, orderBy: { score: "desc" }, select: { score: true } }),
  ]);
  const words = cards.flatMap((c) => (c.meaning ? [{ id: c.id, word: c.word, meaning: c.meaning }] : []));
  if (words.length < QUIZ_MIN_WORDS) {
    return <NotEnoughWords need={QUIZ_MIN_WORDS} have={counts.withMeaning} missing={counts.missingMeaning} />;
  }
  const seed = makeSeed();
  return <QuizGame key={seed} words={words} seed={seed} best={best?.score ?? null} />;
}

/** Tohum: oyun sunucu ve istemcide aynı kurulur; "Tekrar oyna" (refresh) yeni tohum üretir. */
function makeSeed() {
  return `quiz:${Date.now()}`;
}
