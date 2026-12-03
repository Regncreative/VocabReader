"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { fillMissingMeaningsAction } from "@/app/learning/actions";
import { Button } from "@/components/ui/button";
import { SparkleIcon } from "@/components/ui/icons";

/**
 * Anlamı boş kelimeler varsa: "Otomatik doldur" ile çeviri servisinden Türkçe anlamları çeker.
 * Quiz ve Eşleştir yalnızca anlamı olan kelimeleri kullandığı için oyunları açar.
 */
export function FillMeaningsBanner({ missing }: { missing: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "error" } | null>(null);

  const run = () => {
    setMessage(null);
    startTransition(async () => {
      const res = await fillMissingMeaningsAction().catch(() => null);
      if (!res || !res.ok) {
        setMessage({ text: res && !res.ok ? res.error : "Sunucuya ulaşılamadı.", tone: "error" });
        return;
      }
      if (res.unavailable && res.filled === 0) {
        setMessage({ text: "Çeviri servisine ulaşılamadı. İnternet bağlantını kontrol et.", tone: "error" });
      } else {
        const parts = [`${res.filled} kelimenin anlamı eklendi`];
        if (res.failed > 0) parts.push(`${res.failed} kelime için çeviri bulunamadı`);
        if (res.remaining > 0 && res.remaining <= res.failed) parts.push("bunları Vocabulary'den elle ekleyebilirsin");
        else if (res.remaining > 0) parts.push(`${res.remaining} kelime kaldı, tekrar dene`);
        setMessage({ text: parts.join(" · ") + ".", tone: "ok" });
      }
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-game-d/60 bg-game-d/8 px-4 py-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-game-d text-white">
          <SparkleIcon size={15} />
        </div>
        <div className="min-w-0 text-[13px]">
          <div className="font-semibold text-fg">{missing} kelimenin Türkçe anlamı boş</div>
          <div className="text-muted" aria-live="polite">
            {message ? (
              <span className={message.tone === "error" ? "text-danger" : "text-status-learned"}>{message.text}</span>
            ) : (
              "Quiz ve Eşleştir yalnızca anlamı olan kelimeleri kullanır. Google Çeviri ile tek tıkla doldur."
            )}
          </div>
        </div>
      </div>
      <Button variant="primary" size="md" onClick={run} disabled={pending} className="shrink-0">
        {pending ? "Çevriliyor…" : "Otomatik doldur"}
      </Button>
    </div>
  );
}
