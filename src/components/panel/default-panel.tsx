import Link from "next/link";
import { Suspense } from "react";
import { PanelHeader } from "@/components/layout/right-panel";
import { RecentWords, RecentWordsSkeleton } from "@/components/vocabulary/recent-words";

const allLink = (
  <Link href="/vocabulary" className="rounded-md px-1.5 py-1 text-xs font-medium text-muted hover:bg-hover hover:text-fg">
    Tümü
  </Link>
);

/** Sağ panelin varsayılan içeriği: son kaydedilen kelimeler. */
export function DefaultPanel() {
  return (
    <>
      <PanelHeader title="Son kaydedilenler" actions={allLink} />
      <Suspense fallback={<RecentWordsSkeleton />}>
        <RecentWords />
      </Suspense>
    </>
  );
}

/** Başka bir panel içeriğinin altında kullanılan, başlıksız sürüm. */
export function RecentWordsSection() {
  return (
    <section aria-label="Son kaydedilenler" className="mt-8">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-xs font-medium text-muted">Son kaydedilenler</h2>
        {allLink}
      </div>
      <Suspense fallback={<RecentWordsSkeleton />}>
        <RecentWords limit={6} />
      </Suspense>
    </section>
  );
}
