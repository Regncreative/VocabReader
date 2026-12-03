"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { fillExamplesAction } from "@/app/learning/actions";
import { Button } from "@/components/ui/button";
import { SparkleIcon } from "@/components/ui/icons";

/** Cümle oyunları için örnek cümle getirme şeridi (Google'dan İngilizce örnek + tanım). */
export function FillExamplesBanner({ have, need }: { have: number; need: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const run = () =>
    startTransition(async () => {
      setMessage(null);
      const res = await fillExamplesAction().catch(() => null);
      if (!res || !res.ok) {
        setMessage({ tone: "error", text: res && !res.ok ? res.error : "Sunucuya ulaşılamadı." });
        return;
      }
      if (res.unavailable && res.filled === 0) {
        setMessage({ tone: "error", text: "Çeviri servisine ulaşılamadı. İnternet bağlantını kontrol et." });
        return;
      }
      setMessage({ tone: "ok", text: `${res.filled} kelimeye örnek cümle eklendi.` });
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-game-b/50 bg-game-b/6 px-4 py-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-game-b text-white">
          <SparkleIcon size={15} />
        </div>
        <div className="min-w-0 text-[13px]">
          <div className="font-semibold text-fg">
            Örnek cümlesi olan kelime: {have}
            {have < need ? ` (en az ${need} gerekli)` : ""}
          </div>
          <div className="text-muted" aria-live="polite">
            {message ? (
              <span className={message.tone === "error" ? "text-danger" : "text-status-learned"}>{message.text}</span>
            ) : (
              "Boşluk Doldur ve Cümle Kur gerçek cümle kullanır: okurken kaydettiğin cümleler ve Google'dan gelen örnekler."
            )}
          </div>
        </div>
      </div>
      <Button variant="primary" onClick={run} disabled={pending} className="shrink-0">
        {pending ? "Getiriliyor… (~15 sn)" : "Örnek cümle getir"}
      </Button>
    </div>
  );
}
