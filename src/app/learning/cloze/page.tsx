import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ClozeGame } from "@/components/games/cloze-game";
import { FillExamplesBanner } from "@/components/games/fill-examples-banner";
import { ButtonLink } from "@/components/ui/button";
import { Page, PageHeader, Skeleton } from "@/components/ui/page";
import { seededRandom } from "@/lib/learning";
import { shuffleIds } from "@/lib/practice-deck";
import { getDb } from "@/server/db";
import { getSentenceCards } from "@/server/services/sentence-service";

export const metadata: Metadata = { title: "Boşluk Doldur" };
const MIN = 4;

export default function ClozePage() {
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
  const cards = await getSentenceCards(db);
  if (cards.length < MIN) {
    return (
      <Page width="narrow">
        <PageHeader
          title="Boşluk Doldur"
          description="Bu oyun için örnek cümlesi olan en az 4 kelime gerekli."
          actions={<ButtonLink href="/learning">Geri</ButtonLink>}
        />
        <FillExamplesBanner have={cards.length} need={MIN} />
      </Page>
    );
  }
  const seed = makeSeed();
  const ids = new Set(
    shuffleIds(
      cards.map((c) => c.vocabularyId),
      seededRandom(seed),
    ).slice(0, 30),
  );
  return <ClozeGame key={seed} cards={cards.filter((c) => ids.has(c.vocabularyId))} seed={seed} />;
}

function makeSeed() {
  return `cloze:${Date.now()}`;
}
