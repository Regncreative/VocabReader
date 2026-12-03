"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";
import type { TextContent } from "pdfjs-dist/types/src/display/api";
import { memo, useEffect, useRef, useState } from "react";
import { useLexicon } from "@/stores/lexicon-store";
import { applyHighlights } from "./highlights";
import { loadPdfjs } from "./pdfjs";

/** Tek bir canvas için piksel üst sınırı (yüksek zoom + HiDPI'da bellek patlamasın). */
const MAX_CANVAS_PIXELS = 16_777_216;

type Props = {
  doc: PDFDocumentProxy;
  pageNumber: number;
  /** CSS piksel / PDF birimi */
  cssScale: number;
  width: number;
  height: number;
  top: number;
  left: number;
  /** Sayfanın gerçek boyutu (scale=1) öğrenildiğinde bildirilir */
  onPageSize: (pageNumber: number, width: number, height: number) => void;
  /** Sayfa metinleri zoom değişince yeniden çıkarılmasın diye belge düzeyinde önbellek */
  textCache: Map<number, TextContent>;
};

/**
 * Bir PDF sayfasını canvas + seçilebilir metin katmanı olarak çizer.
 * memo: yalnızca sayfa, ölçek veya konum değişince yeniden render edilir; kaydırma sırasında
 * zaten çizilmiş sayfalara dokunulmaz.
 */
export const PdfPage = memo(function PdfPage({
  doc,
  pageNumber,
  cssScale,
  width,
  height,
  top,
  left,
  onPageSize,
  textCache,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const textReady = useRef(false);
  const lexiconVersion = useLexicon((s) => s.version);

  useEffect(() => {
    const canvas = canvasRef.current;
    const textDiv = textLayerRef.current;
    if (!canvas || !textDiv) return;

    let cancelled = false;
    let renderTask: { cancel: () => void } | null = null;
    let textLayer: { cancel: () => void } | null = null;

    (async () => {
      try {
        const [pdfjs, page] = await Promise.all([loadPdfjs(), doc.getPage(pageNumber)]);
        if (cancelled) return;

        const base = page.getViewport({ scale: 1 });
        onPageSize(pageNumber, base.width, base.height);
        const viewport = page.getViewport({ scale: cssScale });

        // Canvas: HiDPI ekranda keskin, ama piksel bütçesi içinde
        const dpr = window.devicePixelRatio || 1;
        const maxScale = Math.sqrt(MAX_CANVAS_PIXELS / (viewport.width * viewport.height));
        const outputScale = Math.min(dpr, maxScale);
        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);

        const task = page.render({
          canvas,
          viewport,
          transform: outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined,
        });
        renderTask = task;

        // Metin katmanı (seçim için) canvas ile paralel hazırlanır
        const textPromise = (async () => {
          let content = textCache.get(pageNumber);
          if (!content) {
            content = await page.getTextContent();
            textCache.set(pageNumber, content);
          }
          if (cancelled) return;
          textReady.current = false;
          textDiv.replaceChildren();
          const layer = new pdfjs.TextLayer({ textContentSource: content, container: textDiv, viewport });
          textLayer = layer;
          await layer.render();
          if (cancelled) return;
          textReady.current = true;
          applyHighlights(textDiv, useLexicon.getState().map);
        })();

        await Promise.all([task.promise, textPromise]);
      } catch (error) {
        const name = (error as { name?: string } | null)?.name;
        if (cancelled || name === "RenderingCancelledException" || name === "AbortException") return;
        console.error(`[reader] Sayfa ${pageNumber} çizilemedi`, error);
        setFailed(true);
      }
    })();

    return () => {
      cancelled = true;
      renderTask?.cancel();
      textLayer?.cancel();
    };
  }, [doc, pageNumber, cssScale, onPageSize, textCache]);

  // Sözlük ya da görülme sayıları değişince vurguyu yenile (canvas yeniden çizilmez)
  useEffect(() => {
    const textDiv = textLayerRef.current;
    if (textDiv && textReady.current) applyHighlights(textDiv, useLexicon.getState().map);
  }, [lexiconVersion]);

  return (
    <div
      className="pdf-page absolute rounded-[2px] bg-white shadow-page"
      style={{ top, left, width, height }}
      data-page-number={pageNumber}
    >
      <canvas ref={canvasRef} className="absolute inset-0 block" style={{ width, height }} aria-hidden="true" />
      <div
        ref={textLayerRef}
        className="textLayer"
        data-page-number={pageNumber}
        style={{ "--total-scale-factor": cssScale } as React.CSSProperties}
      />
      {failed ? (
        <div className="absolute inset-0 flex items-center justify-center text-[13px] text-neutral-500">
          Sayfa {pageNumber} görüntülenemedi.
        </div>
      ) : null}
    </div>
  );
});
