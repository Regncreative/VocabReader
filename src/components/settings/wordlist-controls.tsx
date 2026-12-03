"use client";

import { useState, useTransition } from "react";
import { deleteAllWordsAction, importOxfordAction } from "@/app/settings/actions";
import { Button } from "@/components/ui/button";
import { TrashIcon, VocabularyIcon } from "@/components/ui/icons";

/** Ayarlar: Oxford 3000 yükleme ve tüm kelimeleri silme (iki adımlı onay). */
export function WordListControls({ total, oxfordCount }: { total: number; oxfordCount: number }) {
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const importList = () =>
    startTransition(async () => {
      setMessage(null);
      const res = await importOxfordAction().catch(() => null);
      if (!res || !res.ok) return setMessage({ tone: "error", text: res && !res.ok ? res.error : "Sunucuya ulaşılamadı." });
      setMessage({
        tone: "ok",
        text: res.added > 0 ? `${res.added} kelime eklendi${res.updated ? `, ${res.updated} kelime tamamlandı` : ""}.` : "Liste zaten sözlüğünde.",
      });
    });

  const deleteAll = () =>
    startTransition(async () => {
      setMessage(null);
      const res = await deleteAllWordsAction("SIL").catch(() => null);
      setConfirming(false);
      if (!res || !res.ok) return setMessage({ tone: "error", text: res && !res.ok ? res.error : "Sunucuya ulaşılamadı." });
      setMessage({ tone: "ok", text: `${res.deleted} kelime silindi.` });
    });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-subtle p-4">
        <div className="min-w-0">
          <div className="text-[14px] font-bold text-fg">Oxford 3000</div>
          <div className="text-xs text-muted">
            En sık kullanılan ~3.800 İngilizce kelime; Türkçe anlam, tür ve CEFR seviyesiyle. Sözlüğünde {oxfordCount} tanesi var.
          </div>
        </div>
        <Button variant="primary" onClick={importList} disabled={pending}>
          <VocabularyIcon size={14} /> {pending ? "Yükleniyor…" : "Listeyi yükle"}
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-danger/6 p-4">
        <div className="min-w-0">
          <div className="text-[14px] font-bold text-fg">Tüm kelimeleri sil</div>
          <div className="text-xs text-muted">
            {total} kelime, karşılaşmaları, tekrar ve oyun geçmişiyle birlikte silinir. PDF&apos;ler kalır. Geri alınamaz.
          </div>
        </div>
        {confirming ? (
          <div className="flex gap-2" role="group" aria-label="Silmeyi onayla">
            <Button variant="ghost" onClick={() => setConfirming(false)} disabled={pending}>
              Vazgeç
            </Button>
            <Button variant="danger" onClick={deleteAll} disabled={pending}>
              {pending ? "Siliniyor…" : `Evet, ${total} kelimeyi sil`}
            </Button>
          </div>
        ) : (
          <Button variant="secondary" onClick={() => setConfirming(true)} disabled={pending || total === 0} className="hover:text-danger">
            <TrashIcon size={14} /> Sil
          </Button>
        )}
      </div>

      {message ? (
        <p role="status" className={message.tone === "error" ? "text-[13px] text-danger" : "text-[13px] text-status-learned"}>
          {message.text}
        </p>
      ) : null}
    </div>
  );
}
