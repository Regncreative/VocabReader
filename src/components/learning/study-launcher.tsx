"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Button, Kbd } from "@/components/ui/button";
import { ArrowRightIcon } from "@/components/ui/icons";
import { Segmented, SegmentedButton } from "@/components/ui/segmented";
import { LEARNING_MODES, MODE_LABELS, type LearningMode } from "@/lib/learning";
import { useLearningPrefs } from "@/stores/reader-store";

export type ModeAvailability = Record<LearningMode, { cards: number; blockedReason: string | null; note: string | null }>;

/** Mod seçimi + "Çalışmaya başla". Son seçilen mod hatırlanır; Enter ile başlar. */
export function StudyLauncher({ availability }: { availability: ModeAvailability }) {
  const router = useRouter();
  const preferred = useLearningPrefs((s) => s.mode);
  const setPreferred = useLearningPrefs((s) => s.setMode);
  // Seçilen mod kullanılamıyorsa nedeni gösterilir ve başlat düğmesi pasif olur
  const mode: LearningMode = preferred;

  const current = availability[mode];
  const canStart = current.cards > 0 && !current.blockedReason;
  const start = () => {
    if (canStart) router.push(`/learning/session?mode=${mode}`);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key === "Enter" && t?.tagName !== "INPUT" && t?.tagName !== "TEXTAREA" && t?.tagName !== "A" && t?.tagName !== "BUTTON") {
        e.preventDefault();
        start();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="flex flex-col gap-3">
      <Segmented label="Çalışma modu" className="flex w-full [&>*]:flex-1 [&>*]:justify-center">
        {LEARNING_MODES.map((m) => (
          <SegmentedButton
            key={m}
            active={mode === m}
            onClick={() => setPreferred(m)}
            title={availability[m].blockedReason ?? MODE_LABELS[m].title}
          >
            {MODE_LABELS[m].short}
          </SegmentedButton>
        ))}
      </Segmented>
      <p className="min-h-10 text-[13px] text-muted">
        <span className="font-medium text-fg">{MODE_LABELS[mode].title}.</span>{" "}
        {current.blockedReason ?? MODE_LABELS[mode].description}
        {!current.blockedReason && current.note ? <span className="text-faint"> {current.note}</span> : null}
      </p>
      <Button variant="primary" size="lg" onClick={start} disabled={!canStart} className="w-full justify-between">
        <span>{canStart ? `Çalışmaya başla · ${current.cards} kart` : "Bu modda bugün kart yok"}</span>
        {canStart ? (
          <span className="flex items-center gap-2">
            <Kbd className="bg-white/20 dark:bg-black/15">Enter</Kbd>
            <ArrowRightIcon size={15} />
          </span>
        ) : null}
      </Button>
    </div>
  );
}
