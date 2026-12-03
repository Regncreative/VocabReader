import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { NotEnoughWords } from "@/components/games/game-page";
import { SpellGame } from "@/components/games/spell-game";
import { Page, Skeleton } from "@/components/ui/page";
import { seededRandom } from "@/lib/learning";
import { shuffleIds } from "@/lib/practice-deck";
import { getDb } from "@/server/db";
import { getPracticeCounts } from "@/server/services/practice-service";

export const metadata: Metadata = { title: "Yaz Bakalım" };

export default function SpellPage() {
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
  const [rows, counts] = await Promise.all([
    db.vocabulary.findMany({
      where: { meaning: { not: null }, NOT: { normalizedWord: { contains: " " } } },
      select: { id: true, word: true, meaning: true, partOfSpeech: true, cefr: true, isForgettable: true },
    }),
    getPracticeCounts(db),
  ]);
  const usable = rows.filter((r) => /^[a-z][a-z'-]{1,15}$/i.test(r.word));
  if (usable.length < 4) return <NotEnoughWords need={4} have={counts.withMeaning} missing={counts.missingMeaning} />;

  const seed = makeSeed();
  // Sunucuda örneklem: bilemediklerin önce (en fazla 4), kalanı rastgele
  const random = seededRandom(seed);
  const forgettable = shuffleIds(
    usable.filter((r) => r.isForgettable).map((r) => r.id),
    random,
  ).slice(0, 4);
  const rest = shuffleIds(
    usable.filter((r) => !forgettable.includes(r.id)).map((r) => r.id),
    random,
  ).slice(0, 30);
  const pick = new Set([...forgettable, ...rest]);
  const words = usable
    .filter((r) => pick.has(r.id))
    .map((r) => ({ id: r.id, word: r.word, meaning: r.meaning!, partOfSpeech: r.partOfSpeech, cefr: r.cefr }));
  return <SpellGame key={seed} words={words} seed={seed} />;
}

function makeSeed() {
  return `spell:${Date.now()}`;
}
