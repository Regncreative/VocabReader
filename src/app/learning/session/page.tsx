import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ReviewSession } from "@/components/learning/review-session";
import { EmptyState, Page, Skeleton } from "@/components/ui/page";
import { MODE_LABELS, parseMode } from "@/lib/learning";
import { getDb } from "@/server/db";
import { buildSessionQueue, getChoicePool } from "@/server/queries/learning";

export const metadata: Metadata = { title: "Çalışma" };

export default function SessionPage({ searchParams }: PageProps<"/learning/session">) {
  return (
    <Suspense
      fallback={
        <Page width="narrow">
          <Skeleton className="h-80" />
        </Page>
      }
    >
      <SessionLoader searchParams={searchParams} />
    </Suspense>
  );
}

async function SessionLoader({ searchParams }: { searchParams: PageProps<"/learning/session">["searchParams"] }) {
  const params = await searchParams;
  const mode = parseMode(params.mode);
  const back = (
    <Link href="/learning" className="text-[13px] font-medium text-accent hover:underline">
      Learning&apos;e dön
    </Link>
  );
  if (!mode) {
    return (
      <Page width="narrow">
        <EmptyState title="Geçersiz çalışma modu" action={back} />
      </Page>
    );
  }

  await connection();
  const db = await getDb();
  const [cards, pool] = await Promise.all([buildSessionQueue(db, mode), getChoicePool(db, mode)]);

  if (cards.length === 0) {
    return (
      <Page width="narrow">
        <EmptyState
          title="Bugünlük kart kalmadı"
          description={`${MODE_LABELS[mode].title} modunda şu an tekrar zamanı gelen ya da yeni kelime yok.`}
          action={back}
        />
      </Page>
    );
  }

  // key: aynı URL'ye yeniden gelindiğinde oturum sıfırdan başlasın
  return <ReviewSession key={cards.map((c) => c.id).join(",")} mode={mode} cards={cards} pool={pool} />;
}
