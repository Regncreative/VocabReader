import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PracticeGame } from "@/components/learning/practice-game";
import { ButtonLink } from "@/components/ui/button";
import { LearningIcon } from "@/components/ui/icons";
import { EmptyState, Page, Skeleton } from "@/components/ui/page";
import { GAME_INFO } from "@/lib/gamification";
import { getDb } from "@/server/db";
import { getPracticeDeck, parsePracticeGame } from "@/server/services/practice-service";

export const metadata: Metadata = { title: "Kart Çevir" };

export default function PracticePage({ searchParams }: PageProps<"/learning/practice">) {
  return (
    <Suspense
      fallback={
        <Page width="narrow">
          <Skeleton className="h-80" />
        </Page>
      }
    >
      <PracticeLoader searchParams={searchParams} />
    </Suspense>
  );
}

async function PracticeLoader({ searchParams }: { searchParams: PageProps<"/learning/practice">["searchParams"] }) {
  const params = await searchParams;
  const game = parsePracticeGame(params.game ?? "flip");
  if (game && game !== "flip" && game !== "forgettable") redirect(GAME_INFO[game].href);
  if (!game) {
    return (
      <Page width="narrow">
        <EmptyState title="Geçersiz oyun" action={<ButtonLink href="/learning">Learning&apos;e dön</ButtonLink>} />
      </Page>
    );
  }

  await connection();
  const db = await getDb();
  const cards = await getPracticeDeck(db, game);

  if (cards.length === 0) {
    return (
      <Page width="narrow">
        <EmptyState
          icon={<LearningIcon size={18} />}
          title={game === "forgettable" ? "Forgettable Words listesi boş" : "Sözlüğünde henüz kelime yok"}
          description={
            game === "forgettable"
              ? "Oyunlarda “Bilemedim” dediğin kelimeler burada toplanır."
              : "PDF okurken kelime kaydettikçe oyun destesi dolacak."
          }
          action={
            <ButtonLink href={game === "forgettable" ? GAME_INFO.flip.href : "/library"} variant="primary">
              {game === "forgettable" ? GAME_INFO.flip.title : "PDF Library'ye git"}
            </ButtonLink>
          }
        />
      </Page>
    );
  }

  const seed = makeSeed(game);
  return <PracticeGame key={seed} game={game} cards={cards} seed={seed} />;
}

/** Tohum: ilk karıştırma sunucu ve istemcide aynı olsun; her açılışta farklı sıra gelsin. */
function makeSeed(game: string) {
  return `${game}:${Date.now()}`;
}
