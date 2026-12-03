import { Suspense } from "react";
import { DefaultPanel } from "@/components/panel/default-panel";
import { Skeleton } from "@/components/ui/page";
import { WordDetailPanel } from "@/components/vocabulary/word-detail-panel";

/** Vocabulary sayfasında sağ panel: ?word=<id> seçiliyse kelime detayı, değilse son kaydedilenler. */
export default function VocabularyPanel({ searchParams }: PageProps<"/vocabulary">) {
  return (
    <Suspense fallback={<Skeleton className="h-64" />}>
      <PanelContent searchParams={searchParams} />
    </Suspense>
  );
}

async function PanelContent({ searchParams }: { searchParams: PageProps<"/vocabulary">["searchParams"] }) {
  const params = await searchParams;
  const word = typeof params.word === "string" ? params.word : null;
  if (!word) return <DefaultPanel />;
  return <WordDetailPanel id={word} searchParams={params} />;
}
