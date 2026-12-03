"use client";

import { Kbd } from "@/components/ui/button";
import { useReaderSelection } from "@/stores/reader-store";
import { SelectionCard } from "./selection-card";

/** Sağ panelde, okuyucuda seçilen kelime. Seçim yoksa nasıl kullanılacağını kısaca anlatır. */
export function ReaderSelectionPanel() {
  const selection = useReaderSelection((s) => s.selection);

  if (!selection) {
    return (
      <section aria-label="Seçili kelime" className="rounded-lg bg-subtle px-4 py-4">
        <p className="text-[13px] font-medium text-fg">Bir kelime seç</p>
        <p className="mt-1 text-[13px] text-muted">
          Metinde bir kelimeye tıkla (birkaç kelime için sürükle). Anlık çevirisi burada görünür: yeşil kutu yeni kelime, kırmızı kutu
          sözlüğünde zaten olan kelime demektir.
        </p>
        <dl className="mt-3 grid grid-cols-[auto_1fr] items-center gap-x-2.5 gap-y-1.5 text-xs text-muted">
          <dt><Kbd>S</Kbd></dt>
          <dd>Yeni kelimeyi çevirisiyle kaydet</dd>
          <dt><Kbd>Esc</Kbd></dt>
          <dd>Seçimi kapat</dd>
          <dt><Kbd>← →</Kbd></dt>
          <dd>Önceki / sonraki sayfa</dd>
        </dl>
      </section>
    );
  }

  return (
    <section aria-label="Seçili kelime" className="animate-fade-in">
      <SelectionCard />
      <p className="mt-4 truncate text-2xs text-faint" title={selection.pdfName}>
        {selection.pdfName}
      </p>
    </section>
  );
}
