import Link from "next/link";
import { connection } from "next/server";
import { EmptyState, Skeleton } from "@/components/ui/page";
import { StatusBadge } from "@/components/ui/status-badge";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/format";
import { getDb } from "@/server/db";
import { getRecentWords } from "@/server/queries/overview";
import { WordBadge } from "./word-chip-card";

/**
 * Son kaydedilen kelimeler — gerçek veritabanı verisi (sağ panel). Renkli baş harf, serif kelime,
 * anlam, kaynak ve "ne zaman" bilgisi.
 */
export async function RecentWords({ limit = 8 }: { limit?: number; dense?: boolean }) {
  await connection();
  const db = await getDb();
  const words = await getRecentWords(db, limit);
  const now = new Date();

  if (words.length === 0) {
    return (
      <EmptyState
        inline
        title="Henüz kelime yok"
        description="PDF okurken bir kelimeyi seçip S tuşuna bas; burada birikmeye başlar."
      />
    );
  }

  return (
    <ul className="space-y-1.5">
      {words.map((w, i) => (
        <li key={w.id} className="animate-rise-in" style={{ animationDelay: `${i * 30}ms` }}>
          <Link
            href={`/vocabulary?word=${w.id}`}
            className="group flex items-center gap-3 rounded-2xl p-2 transition-colors hover:bg-hover"
          >
            <WordBadge cefr={w.cefr} className="h-9 w-9" />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span className="truncate font-serif text-[16px] font-semibold leading-5 text-fg group-hover:text-accent">{w.word}</span>
                <span className="shrink-0 text-2xs tabular-nums text-faint">{formatRelative(w.createdAt, now)}</span>
              </span>
              <span className="mt-0.5 flex items-center justify-between gap-2">
                <span className={cn("truncate text-[13px] leading-5", w.meaning ? "text-muted" : "italic text-faint")}>
                  {w.meaning ?? "anlam yok"}
                </span>
                <StatusBadge status={w.status} className="h-5 shrink-0 px-1.5" />
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function RecentWordsSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2 py-1">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-12" />
      ))}
    </div>
  );
}
