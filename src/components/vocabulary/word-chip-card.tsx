import Link from "next/link";
import { FileTextIcon } from "@/components/ui/icons";
import { StatusBadge } from "@/components/ui/status-badge";
import { cn } from "@/lib/cn";
import type { VocabularyStatusKey } from "@/lib/format";

/** Kelimenin baş harfinden türetilen sabit renk (sözlükte aynı kelime hep aynı renkte). */
const PALETTE = [
  { band: "from-game-b to-game-a", tile: "bg-game-b" },
  { band: "from-game-c to-game-b", tile: "bg-game-c" },
  { band: "from-game-d to-game-a", tile: "bg-game-d" },
  { band: "from-game-a to-game-d", tile: "bg-game-a" },
];
export function wordColor(word: string) {
  return PALETTE[(word.toLowerCase().charCodeAt(0) || 0) % PALETTE.length];
}

const LEVEL_TONE: Record<string, string> = {
  a1: "bg-game-c/15 text-status-learned ring-game-c/30",
  a2: "bg-[#5b8cff]/15 text-[#3b6fe0] ring-[#5b8cff]/30 dark:text-[#8fb0ff]",
  b1: "bg-game-b/14 text-game-b ring-game-b/30",
  b2: "bg-game-d/18 text-status-learning ring-game-d/35",
  c1: "bg-game-a/14 text-game-a ring-game-a/30",
};

/**
 * Kelime rozeti: Oxford CEFR seviyesi (A1 … C1, seviyeye göre renk). Seviyesi olmayan,
 * okurken kaydedilmiş kelimeler sayfa ikonu gösterir.
 */
export function WordBadge({ cefr, className }: { cefr?: string | null; className?: string }) {
  const tone = cefr ? LEVEL_TONE[cefr] : null;
  return (
    <span
      className={cn(
        "flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl ring-1 ring-inset",
        tone ?? "bg-subtle text-muted ring-line",
        className,
      )}
      title={cefr ? `Oxford seviyesi: ${cefr.toUpperCase()}` : "Okurken kaydedildi"}
    >
      {cefr ? (
        <span className="text-[13px] font-black leading-none tracking-tight">{cefr.toUpperCase()}</span>
      ) : (
        <FileTextIcon size={16} />
      )}
    </span>
  );
}

export type WordChip = {
  id: string;
  word: string;
  meaning: string | null;
  partOfSpeech: string | null;
  status: VocabularyStatusKey;
  source: string | null;
  when: string;
  seen: number;
};

/** "Son kaydedilenler" kartı: renkli bant, serif kelime, anlam, kaynak ve zaman. */
export function WordChipCard({ w, index = 0, className }: { w: WordChip; index?: number; className?: string }) {
  return (
    <Link
      href={`/vocabulary?word=${w.id}`}
      className={cn(
        "group flex flex-col overflow-hidden rounded-[18px] bg-elevated shadow-card ring-1 ring-line animate-deal",
        "transition-[translate,box-shadow] duration-200 hover:-translate-y-1 hover:shadow-popover",
        className,
      )}
      style={{ animationDelay: `${index * 45}ms` }}
    >
      <div className={cn("h-1.5 bg-gradient-to-r", wordColor(w.word).band)} />
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-2xs font-medium text-faint">{w.partOfSpeech ?? "kelime"}</span>
          <StatusBadge status={w.status} />
        </div>
        <div className="mt-3 truncate font-serif text-[24px] font-semibold leading-7 text-fg group-hover:text-accent">{w.word}</div>
        <div className={cn("mt-0.5 line-clamp-2 text-[13px] leading-5", w.meaning ? "text-muted" : "italic text-faint")}>
          {w.meaning ?? "anlam yok"}
        </div>
        <div className="mt-auto flex items-center justify-between gap-2 pt-4 text-2xs text-faint">
          <span className="min-w-0 truncate">{w.source ?? "—"}</span>
          <span className="shrink-0 tabular-nums">{w.when}</span>
        </div>
      </div>
    </Link>
  );
}
