import { STATUS_LABELS, type VocabularyStatusKey } from "@/lib/format";
import { cn } from "@/lib/cn";

const tone: Record<VocabularyStatusKey, { dot: string; text: string }> = {
  NEW: { dot: "bg-game-b", text: "bg-game-b/10 text-game-b" },
  LEARNING: { dot: "bg-game-d", text: "bg-game-d/14 text-status-learning" },
  LEARNED: { dot: "bg-game-c", text: "bg-game-c/14 text-status-learned" },
};

/** Öğrenme durumu: renkli nokta + etiket. Tüm ekranlarda aynı görünür. */
export function StatusBadge({ status, className }: { status: VocabularyStatusKey; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-full px-2 text-2xs font-semibold",
        tone[status].text,
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", tone[status].dot)} aria-hidden="true" />
      {STATUS_LABELS[status]}
    </span>
  );
}
