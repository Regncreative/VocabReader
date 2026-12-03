import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { BuilderGame } from "@/components/games/builder-game";
import { FillExamplesBanner } from "@/components/games/fill-examples-banner";
import { ButtonLink } from "@/components/ui/button";
import { Page, PageHeader, Skeleton } from "@/components/ui/page";
import { seededRandom } from "@/lib/learning";
import { shuffleIds } from "@/lib/practice-deck";
import { sentenceWords } from "@/lib/write-games";
import { getDb } from "@/server/db";
import { getSentenceCards, sentenceKey, translateSentences } from "@/server/services/sentence-service";

export const metadata: Metadata = { title: "Cümle Kur" };
const MIN = 3;

export default function BuilderPage() {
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
  const all = (await getSentenceCards(db)).filter((c) => sentenceWords(c.sentence));
  const seed = makeSeed();
  const picked = shuffleIds(
    all.map((c) => c.vocabularyId),
    seededRandom(seed),
  ).slice(0, 12);
  const byId = new Map(all.map((c) => [c.vocabularyId, c]));
  const chosen = picked.map((id) => byId.get(id)!);
  // Cümle çevirileri: önce önbellek, eksikler çeviri servisinden (internet gerekir)
  const translations = await translateSentences(
    db,
    chosen.map((c) => c.sentence),
  );
  const cards = chosen.flatMap((c) => {
    const key = sentenceKey(c.sentence);
    const translation = translations.get(key);
    return translation ? [{ vocabularyId: c.vocabularyId, word: c.word, sentence: key, translation }] : [];
  });

  if (cards.length < MIN) {
    return (
      <Page width="narrow">
        <PageHeader
          title="Cümle Kur"
          description={
            all.length >= MIN
              ? "Cümleler çevrilemedi. İlk açılışta çeviri için internet gerekir; çevrilen cümleler sonra çevrimdışı da çalışır."
              : "Bu oyun için örnek cümlesi olan en az 3 kelime gerekli."
          }
          actions={<ButtonLink href="/learning">Geri</ButtonLink>}
        />
        <FillExamplesBanner have={all.length} need={MIN} />
      </Page>
    );
  }
  return <BuilderGame key={seed} cards={cards} seed={seed} />;
}

function makeSeed() {
  return `builder:${Date.now()}`;
}
