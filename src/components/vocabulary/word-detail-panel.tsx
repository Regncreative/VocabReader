import Link from "next/link";
import { connection } from "next/server";
import { PanelHeader } from "@/components/layout/right-panel";
import { HighlightedSentence } from "@/components/reader/highlighted-sentence";
import { buttonClasses } from "@/components/ui/button";
import { CloseIcon } from "@/components/ui/icons";
import { EmptyState } from "@/components/ui/page";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatDate } from "@/lib/format";
import { formatInterval } from "@/lib/learning";
import { isPartOfSpeech, PART_OF_SPEECH_LABELS } from "@/lib/vocabulary";
import { readVocabularyParams, vocabularyHref } from "@/lib/vocabulary-url";
import { getDb } from "@/server/db";
import { getVocabularyDetail } from "@/server/queries/vocabulary";
import { cn } from "@/lib/cn";
import { wordColor } from "./word-chip-card";
import { SpeakButton } from "@/components/games/game-kit";
import { OpenPanelOnMount } from "./open-panel-on-mount";
import { WordDetailForm } from "./word-detail-form";

const DAY_MS = 86_400_000;

/** Sağ paneldeki kelime detayı (Vocabulary sayfasında ?word=<id>). */
export async function WordDetailPanel({
  id,
  searchParams,
}: {
  id: string;
  searchParams: Record<string, string | string[] | undefined>;
}) {
  await connection();
  const db = await getDb();
  const detail = await getVocabularyDetail(db, id);
  const params = readVocabularyParams(searchParams);
  const closeHref = vocabularyHref(params, { word: null });

  const closeLink = (
    <Link href={closeHref} scroll={false} aria-label="Detayı kapat" title="Detayı kapat" className={buttonClasses("ghost", "icon-sm")}>
      <CloseIcon size={14} />
    </Link>
  );

  if (!detail) {
    return (
      <>
        <PanelHeader title="Kelime" actions={closeLink} />
        <EmptyState inline title="Kelime bulunamadı" description="Bu kelime silinmiş olabilir." />
      </>
    );
  }

  const now = new Date();
  const progress = detail.progress;
  const daysToReview = progress ? Math.ceil((progress.nextReviewAt.getTime() - now.getTime()) / DAY_MS) : null;
  const nextReview =
    detail.status === "LEARNED"
      ? "Öğrenildi"
      : !progress || daysToReview === null
        ? "Henüz çalışılmadı"
        : daysToReview <= 0
          ? "Şimdi"
          : formatInterval(daysToReview);

  return (
    <article aria-label={`Kelime detayı: ${detail.word}`} className="animate-fade-in">
      <OpenPanelOnMount trigger={detail.id} />
      <PanelHeader title="Kelime" actions={closeLink} />

      {/* Kahraman kart: renkli bant üzerinde kelime ve anlamı */}
      <header className={cn("relative overflow-hidden rounded-[20px] bg-gradient-to-br p-5 text-white shadow-card", wordColor(detail.word).band)}>
        <span aria-hidden="true" className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-white/15" />
        <span aria-hidden="true" className="pointer-events-none absolute -bottom-8 left-10 h-20 w-20 rounded-full bg-black/10" />
        <div className="relative flex items-center justify-between gap-2 text-2xs font-semibold text-white/80">
          <span>
            {detail.partOfSpeech
              ? isPartOfSpeech(detail.partOfSpeech)
                ? PART_OF_SPEECH_LABELS[detail.partOfSpeech]
                : detail.partOfSpeech
              : "kelime"}
          </span>
          <StatusBadge status={detail.status} className="bg-white/90" />
        </div>
        <div className="relative mt-3 flex items-start justify-between gap-3">
          <h2 className="min-w-0 break-words font-serif text-[34px] font-semibold leading-[1.05] tracking-tight">{detail.word}</h2>
          <SpeakButton text={detail.word} className="mt-1 bg-white/20 text-white hover:bg-white/30" />
        </div>
        <p className={cn("relative mt-2 text-[17px] font-bold leading-snug", !detail.meaning && "font-medium italic text-white/75")}>
          {detail.meaning ?? "Türkçe anlamı girilmemiş"}
        </p>
        {detail.isForgettable ? (
          <span className="relative mt-3 inline-flex rounded-full bg-black/20 px-2.5 py-0.5 text-2xs font-bold">
            Forgettable · {detail.forgottenCount} kez bilinemedi
          </span>
        ) : null}
      </header>

      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
        {[
          { label: "Karşılaşma", value: `${detail.occurrenceCount}×`, tone: "text-game-b" },
          { label: "Sonraki tekrar", value: nextReview, tone: "text-game-a" },
          { label: "Tekrar aralığı", value: progress ? `${progress.interval} gün` : "—", tone: "text-status-learning" },
          { label: "Kaydedilme", value: formatDate(detail.createdAt), tone: "text-status-learned" },
        ].map((item) => (
          <div key={item.label} className="rounded-2xl bg-subtle px-3 py-2.5">
            <dt className="text-2xs font-semibold text-faint">{item.label}</dt>
            <dd className={cn("mt-0.5 truncate text-[14px] font-extrabold tabular-nums", item.tone)}>{item.value}</dd>
          </div>
        ))}
      </dl>

      <WordDetailForm
        key={detail.id}
        vocabulary={{
          id: detail.id,
          word: detail.word,
          meaning: detail.meaning,
          definition: detail.definition,
          partOfSpeech: detail.partOfSpeech,
          exampleSentence: detail.exampleSentence,
          status: detail.status,
        }}
        afterDeleteHref={closeHref}
      >
        <section aria-label="Karşılaşmalar" className="mt-8">
          <h3 className="mb-2 text-xs font-bold text-muted">Karşılaşmalar · {detail.occurrences.length}</h3>
          {detail.occurrences.length === 0 ? (
            <p className="text-[13px] text-faint">Kayıtlı karşılaşma yok; kaynak PDF kütüphaneden silinmiş olabilir.</p>
          ) : (
            <ol className="space-y-2">
              {detail.occurrences.map((occ, i) => (
                <li key={occ.id}>
                  <Link
                    href={`/reader/${occ.pdfDocument.id}?page=${occ.pageNumber}`}
                    className="group block rounded-2xl border-l-4 border-accent/60 bg-subtle px-3 py-2.5 transition-colors hover:border-accent hover:bg-hover"
                    title={`Sayfa ${occ.pageNumber}: PDF'te aç`}
                  >
                    <div className="flex items-baseline justify-between gap-3 text-xs">
                      <span className="min-w-0 truncate font-medium text-fg">{occ.pdfDocument.filename}</span>
                      <span className="shrink-0 tabular-nums text-faint group-hover:text-accent">
                        {i === 0 ? "ilk · " : ""}s. {occ.pageNumber} →
                      </span>
                    </div>
                    {occ.contextSentence ? (
                      <p className="mt-1 line-clamp-3 font-serif text-[14px] leading-snug text-muted">
                        <HighlightedSentence sentence={occ.contextSentence} word={detail.word} />
                      </p>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </section>
      </WordDetailForm>

      <p className="mt-8 text-2xs text-faint">
        Anahtar <span className="font-mono">{detail.normalizedWord}</span>
      </p>
    </article>
  );
}
