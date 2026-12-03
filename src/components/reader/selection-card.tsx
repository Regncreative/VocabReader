"use client";

import { SpeakButton } from "@/components/games/game-kit";
import Link from "next/link";
import { useId } from "react";
import { Button, Kbd } from "@/components/ui/button";
import { ArrowUpRightIcon, CheckIcon } from "@/components/ui/icons";
import { StatusBadge } from "@/components/ui/status-badge";
import { cn } from "@/lib/cn";
import { FIELD_LIMITS, isPartOfSpeech, PART_OF_SPEECH_LABELS } from "@/lib/vocabulary";
import { useReaderSelection, type TranslationState } from "@/stores/reader-store";
import { HighlightedSentence } from "./highlighted-sentence";
import { saveCurrentSelection } from "./selection-actions";

const posLabel = (pos: string | null) => (pos && isPartOfSpeech(pos) ? PART_OF_SPEECH_LABELS[pos] : pos);

/**
 * Seçilen kelimenin kartı.
 *  - Sözlükte YOK  → yeşil kutu: anlık çeviri + alternatif anlamlar + "Kaydet" (S)
 *  - Sözlükte VAR  → kırmızı kutu: yalnızca anlamı (kaydetme seçeneği yok)
 * Okuyucudaki küçük kartta ve sağ panelde aynı bileşen kullanılır; durum ortak store'dadır.
 */
export function SelectionCard({ compact = false }: { compact?: boolean }) {
  const selection = useReaderSelection((s) => s.selection);
  const lookup = useReaderSelection((s) => s.lookup);
  if (!selection) return null;

  return (
    <div data-selection-card="">
      <div className="flex items-baseline justify-between gap-3">
        <h3
          className={cn(
            "min-w-0 truncate font-serif font-semibold tracking-tight text-fg",
            compact ? "text-[20px] leading-7" : "text-[24px] leading-8",
          )}
        >
          {selection.word}
        </h3>
        <span className="flex shrink-0 items-center gap-2">
          <SpeakButton text={selection.word} className="h-7 w-7 rounded-lg" />
          <span className="text-xs tabular-nums text-faint">s. {selection.pageNumber}</span>
        </span>
      </div>

      <div className="mt-3">
        {!lookup || lookup.status === "loading" ? (
          <div className="h-[72px] animate-pulse rounded-lg bg-subtle" aria-label="Çeviri yükleniyor" role="status" />
        ) : lookup.status === "error" ? (
          <p className="rounded-lg bg-subtle px-3 py-2.5 text-[13px] text-danger">{lookup.error}</p>
        ) : lookup.vocabulary ? (
          <KnownWordBox compact={compact} />
        ) : lookup.english === "not_english" ? (
          <NotEnglishBox />
        ) : (
          <NewWordBox />
        )}
      </div>

      {selection.sentence ? (
        <p className="mt-3 font-serif text-[15px] leading-[1.55] text-muted">
          <HighlightedSentence sentence={selection.sentence} word={selection.word} />
        </p>
      ) : null}
    </div>
  );
}

/** Kırmızı kutu: kelime zaten sözlükte. Yalnızca anlamı gösterir. */
function KnownWordBox({ compact }: { compact: boolean }) {
  const lookup = useReaderSelection((s) => s.lookup);
  const save = useReaderSelection((s) => s.save);
  if (lookup?.status !== "ready" || !lookup.vocabulary) return null;
  const v = lookup.vocabulary;
  const fallback = lookup.translation?.status === "ok" ? lookup.translation.meaning : null;
  const justCreated = save.status === "done" && save.outcome === "created";

  return (
    <div
      className={cn(
        "rounded-lg px-3.5 py-3 ring-1 ring-inset animate-fade-in",
        justCreated ? "bg-status-learned/10 ring-status-learned/35" : "bg-danger/8 ring-danger/30",
      )}
      data-testid="translation-box"
      data-state={justCreated ? "saved" : "known"}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={cn("inline-flex items-center gap-1 text-2xs font-semibold", justCreated ? "text-status-learned" : "text-danger")}>
          {justCreated ? (
            <>
              <CheckIcon size={12} /> Sözlüğe eklendi
            </>
          ) : (
            "Sözlüğünde var"
          )}
        </span>
        {v.partOfSpeech ? <span className="text-2xs text-faint">{posLabel(v.partOfSpeech)}</span> : null}
      </div>
      <p className="mt-1 text-[17px] font-semibold leading-6 text-fg">
        {v.meaning ?? fallback ?? <span className="text-[13px] font-normal text-muted">Anlam girilmemiş</span>}
      </p>
      {!compact ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-faint">
          <StatusBadge status={v.status} />
          <span className="tabular-nums">{v.occurrenceCount} karşılaşma</span>
          <Link href={`/vocabulary?word=${v.id}`} className="inline-flex items-center gap-0.5 font-medium text-muted hover:text-fg">
            Sözlükte aç <ArrowUpRightIcon size={12} />
          </Link>
        </div>
      ) : null}
      {save.status === "done" && save.outcome !== "created" ? (
        <p className="mt-2 text-2xs text-muted animate-fade-in">{save.message}</p>
      ) : null}
    </div>
  );
}

/** Yeşil kutu: kelime sözlükte yok. Anlık çeviri, alternatif anlamlar ve kaydetme. */
function NewWordBox() {
  const lookup = useReaderSelection((s) => s.lookup);
  const save = useReaderSelection((s) => s.save);
  const draft = useReaderSelection((s) => s.meaningDraft);
  const posDraft = useReaderSelection((s) => s.posDraft);
  const setDraft = useReaderSelection((s) => s.setDraft);
  const inputId = useId();
  if (lookup?.status !== "ready") return null;
  const t: TranslationState | null = lookup.translation;
  const ok = t?.status === "ok";

  return (
    <div
      className="rounded-lg bg-status-learned/10 px-3.5 py-3 ring-1 ring-status-learned/35 ring-inset animate-fade-in"
      data-testid="translation-box"
      data-state="new"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-2xs font-semibold text-status-learned">Yeni kelime</span>
        {ok && posDraft ? <span className="text-2xs text-faint">{posLabel(posDraft)}</span> : null}
      </div>

      {ok ? (
        <>
          <p className="mt-1 text-[17px] font-semibold leading-6 text-fg">{draft || t.meaning}</p>
          {t.alternatives.length > 0 ? (
            <div className="mt-2 space-y-1.5">
              {t.alternatives.slice(0, 3).map((group) => (
                <div key={group.partOfSpeech ?? "x"} className="flex flex-wrap items-baseline gap-1">
                  {group.partOfSpeech ? (
                    <span className="mr-0.5 text-2xs text-faint">{posLabel(group.partOfSpeech)}</span>
                  ) : null}
                  {group.terms.map((term) => {
                    const active = term === draft;
                    return (
                      <button
                        key={term}
                        type="button"
                        onClick={() => setDraft(term, group.partOfSpeech && isPartOfSpeech(group.partOfSpeech) ? group.partOfSpeech : null)}
                        className={cn(
                          "rounded-full px-2 py-0.5 text-xs transition-colors",
                          active
                            ? "bg-status-learned text-white"
                            : "bg-canvas/70 text-muted ring-1 ring-line ring-inset hover:text-fg dark:bg-black/20",
                        )}
                        title="Kaydedilecek anlam olarak seç"
                      >
                        {term}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          ) : null}
        </>
      ) : (
        <div className="mt-1.5">
          <label htmlFor={inputId} className="text-xs text-muted">
            {t?.status === "unavailable" ? t.reason : "Çeviri bulunamadı."} Anlamı kendin yazabilirsin:
          </label>
          <input
            id={inputId}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={FIELD_LIMITS.meaning}
            placeholder="Türkçe karşılığı"
            className="mt-1.5 h-8 w-full rounded-md bg-canvas px-2.5 text-[13px] text-fg outline-none ring-1 ring-line ring-inset placeholder:text-faint focus:ring-status-learned"
          />
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="text-2xs text-faint">{ok ? (t.cached ? "Önbellekten" : "Google Çeviri") : ""}</span>
        <Button
          size="sm"
          variant="primary"
          className="bg-status-learned hover:bg-status-learned hover:brightness-95"
          onClick={() => void saveCurrentSelection()}
          disabled={save.status === "saving"}
          title="Kelimeyi çevirisiyle kaydet (S)"
        >
          {save.status === "saving" ? "Kaydediliyor…" : "Kaydet"}
          <Kbd className="bg-white/25 text-white">S</Kbd>
        </Button>
      </div>
      {save.status === "error" ? (
        <p role="alert" className="mt-2 text-xs text-danger">
          {save.error}
        </p>
      ) : null}
    </div>
  );
}

/** Kelime İngilizce değil (özel isim, başka dil): sözlüğe eklenmez. */
function NotEnglishBox() {
  const lookup = useReaderSelection((s) => s.lookup);
  if (lookup?.status !== "ready") return null;
  const t = lookup.translation;
  return (
    <div className="rounded-lg bg-subtle px-3.5 py-3 ring-1 ring-line ring-inset animate-fade-in" data-testid="translation-box" data-state="not-english">
      <div className="text-2xs font-semibold text-muted">İngilizce kelime değil</div>
      <p className="mt-1 text-[13px] leading-5 text-muted">
        Bu kelime İngilizce sözlükte bulunamadı (özel isim ya da başka bir dil olabilir). Sözlüğe eklenmez.
      </p>
      {t?.status === "ok" ? <p className="mt-1.5 text-xs text-faint">Otomatik çeviri: {t.meaning}</p> : null}
    </div>
  );
}
