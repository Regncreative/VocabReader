"use client";

import { useState, useTransition } from "react";
import { deletePdfAction } from "@/app/library/actions";
import { Button } from "@/components/ui/button";
import { TrashIcon } from "@/components/ui/icons";

/**
 * İki adımlı silme: önce sonucu açıklayan onay, sonra silme. Kelime kayıtları korunur;
 * yalnızca bu PDF'teki karşılaşmalar ve dosya silinir.
 */
export function DeletePdfButton({ id, filename, occurrences }: { id: string; filename: string; occurrences: number }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!confirming) {
    return (
      <Button
        variant="ghost"
        size="icon-sm"
        className="hover:text-danger"
        aria-label={`${filename} dosyasını sil`}
        title="Sil"
        onClick={() => {
          setError(null);
          setConfirming(true);
        }}
      >
        <TrashIcon size={14} />
      </Button>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1.5 rounded-lg bg-elevated p-2.5 shadow-popover animate-pop-in" role="group" aria-label="Silmeyi onayla">
      <p className="max-w-64 text-right text-xs text-muted">
        PDF dosyası silinecek.
        {occurrences > 0 ? ` Bu PDF'teki ${occurrences} kelime karşılaşması da silinir; kelimeler kalır.` : ""}
      </p>
      <div className="flex gap-1.5">
        <Button size="sm" variant="ghost" onClick={() => setConfirming(false)} disabled={pending}>
          Vazgeç
        </Button>
        <Button
          size="sm"
          variant="danger"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const res = await deletePdfAction(id);
              if (!res.ok) {
                setError(res.error ?? "Silinemedi.");
                setConfirming(false);
              }
            })
          }
        >
          {pending ? "Siliniyor…" : "Sil"}
        </Button>
      </div>
      {error ? <p className="text-xs text-danger">{error}</p> : null}
    </div>
  );
}
