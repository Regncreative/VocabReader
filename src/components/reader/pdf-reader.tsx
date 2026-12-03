"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";
import type { TextContent } from "pdfjs-dist/types/src/display/api";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ButtonLink, Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/page";
import {
  computeLayout,
  currentPageIndex,
  PAD_X,
  pageIndexAt,
  type PageSize,
  type ReaderLayout,
  scrollTopForPage,
  visibleRange,
} from "@/lib/reader-layout";
import {
  clampZoom,
  MAX_ZOOM,
  MIN_ZOOM,
  nextZoomStep,
  useReaderPrefs,
  useReaderSelection,
  type ReaderSelection,
} from "@/stores/reader-store";
import { PdfPage } from "./pdf-page";
import { createPdfLoadingTask, PDF_TO_CSS_UNITS } from "./pdfjs";
import { ReaderToolbar } from "./reader-toolbar";
import { recordPageViewAction } from "@/app/reader/actions";
import { useLexicon } from "@/stores/lexicon-store";
import { countLexiconWords } from "./highlights";
import { detectSelection, selectWordAt } from "./selection";
import { saveCurrentSelection, selectAndLookup } from "./selection-actions";
import { POPOVER_WIDTH, SelectionPopover } from "./selection-popover";
import { useReadingPosition } from "./use-reading-position";

type Props = {
  pdfId: string;
  filename: string;
  fileSize: number;
  initialPage: number;
};

type Popover = { x: number; y: number; word: string };

function isTypingTarget(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
}

export function PdfReader({ pdfId, filename, fileSize, initialPage }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);

  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [sizes, setSizes] = useState<PageSize[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [containerWidth, setContainerWidth] = useState(0);
  const [range, setRange] = useState<[number, number]>([0, -1]);
  const [currentPage, setCurrentPage] = useState(initialPage);
  const [positionReady, setPositionReady] = useState(false);
  const [popover, setPopover] = useState<Popover | null>(null);

  const fitWidth = useReaderPrefs((s) => s.fitWidth);
  const storedZoom = useReaderPrefs((s) => s.zoom);
  const setZoom = useReaderPrefs((s) => s.setZoom);
  const setFitWidth = useReaderPrefs((s) => s.setFitWidth);
  const setSelection = useReaderSelection((s) => s.setSelection);

  // ---- Belgeyi yükle -------------------------------------------------------
  useEffect(() => {
    let cancelled = false;
    let destroy: (() => void) | null = null;

    (async () => {
      try {
        const task = await createPdfLoadingTask(`/api/pdfs/${pdfId}/file`, fileSize);
        destroy = () => void task.destroy();
        if (cancelled) return destroy();
        const loaded = await task.promise;
        const first = await loaded.getPage(1);
        const { width, height } = first.getViewport({ scale: 1 });
        if (cancelled) return;
        // Tüm sayfalar başlangıçta ilk sayfanın boyutunda varsayılır; farklı olanlar
        // çizildikçe gerçek boyutlarıyla güncellenir (yüzlerce sayfayı önden açmamak için).
        setSizes(Array.from({ length: loaded.numPages }, () => ({ width, height })));
        setDoc(loaded);
      } catch (error) {
        if (cancelled) return;
        console.error("[reader] PDF açılamadı", error);
        const name = (error as { name?: string } | null)?.name;
        setLoadError(
          name === "PasswordException"
            ? "Bu PDF parola korumalı; açılamıyor."
            : "PDF açılamadı. Dosya bozuk olabilir ya da diskten silinmiş olabilir.",
        );
      }
    })();

    return () => {
      cancelled = true;
      destroy?.();
      setDoc(null);
      setSizes(null);
    };
  }, [pdfId, fileSize, reloadKey]);

  // Okuyucudan çıkınca sağ paneldeki seçim temizlensin
  useEffect(() => () => setSelection(null), [setSelection]);

  // ---- Konteyner ölçüsü ----------------------------------------------------
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    // contentRect: kaydırma çubuğu hariç, kesirli genişlik → aşağı yuvarlanır (taşma olmasın)
    const ro = new ResizeObserver(([entry]) => setContainerWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    setContainerWidth(Math.floor(el.getBoundingClientRect().width) - (el.offsetWidth - el.clientWidth));
    return () => ro.disconnect();
  }, []);

  // ---- Ölçek ve yerleşim ---------------------------------------------------
  const zoom = useMemo(() => {
    if (!fitWidth || !sizes || containerWidth === 0) return storedZoom;
    // Aşağı yuvarla: sayfa konteynerden bir piksel bile taşmasın (yatay kaydırma çıkmasın)
    const fit = (containerWidth - PAD_X * 2) / (sizes[0].width * PDF_TO_CSS_UNITS);
    return clampZoom(Math.floor(fit * 100) / 100);
  }, [fitWidth, sizes, containerWidth, storedZoom]);
  const cssScale = zoom * PDF_TO_CSS_UNITS;

  const layout = useMemo<ReaderLayout | null>(
    () => (sizes && containerWidth > 0 ? computeLayout(sizes, cssScale, containerWidth) : null),
    [sizes, cssScale, containerWidth],
  );

  const textCache = useMemo(() => new Map<number, TextContent>(), [doc]); // eslint-disable-line react-hooks/exhaustive-deps

  const onPageSize = useCallback((pageNumber: number, width: number, height: number) => {
    setSizes((prev) => {
      if (!prev) return prev;
      const cur = prev[pageNumber - 1];
      if (!cur || (Math.abs(cur.width - width) < 0.5 && Math.abs(cur.height - height) < 0.5)) return prev;
      const next = prev.slice();
      next[pageNumber - 1] = { width, height };
      return next;
    });
  }, []);

  // ---- Kaydırma ------------------------------------------------------------
  const scrollTopRef = useRef(0);
  const prevLayoutRef = useRef<ReaderLayout | null>(null);
  const rafRef = useRef<number | null>(null);

  const syncFromScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el || !layout) return;
    scrollTopRef.current = el.scrollTop;
    const [a, b] = visibleRange(layout, el.scrollTop, el.clientHeight, 1);
    setRange((prev) => (prev[0] === a && prev[1] === b ? prev : [a, b]));
    setCurrentPage(currentPageIndex(layout, el.scrollTop, el.clientHeight) + 1);
  }, [layout]);

  const onScroll = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      syncFromScroll();
    });
  }, [syncFromScroll]);

  useEffect(() => () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
  }, []);

  // Yerleşim değişince (zoom, pencere genişliği, sayfa boyutu) okunan yeri koru;
  // ilk yerleşimde kalınan sayfaya git.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || !layout) return;
    const prev = prevLayoutRef.current;
    prevLayoutRef.current = layout;

    if (!prev) {
      el.scrollTop = scrollTopForPage(layout, initialPage - 1);
      setPositionReady(true);
    } else if (prev !== layout) {
      const y = scrollTopRef.current;
      const i = pageIndexAt(prev, y);
      const frac = prev.heights[i] ? (y - prev.tops[i]) / (prev.heights[i] + 0.0001) : 0;
      el.scrollTop = layout.tops[i] + frac * layout.heights[i];
      setPopover(null); // konum değişti; kart yanlış yerde kalmasın
    }
    syncFromScroll();
  }, [layout, initialPage, syncFromScroll]);

  const goToPage = useCallback(
    (page: number) => {
      const el = scrollRef.current;
      if (!el || !layout) return;
      el.scrollTop = scrollTopForPage(layout, page - 1);
    },
    [layout],
  );

  // ---- Zoom ----------------------------------------------------------------
  const zoomIn = useCallback(() => setZoom(nextZoomStep(zoom, 1)), [zoom, setZoom]);
  const zoomOut = useCallback(() => setZoom(nextZoomStep(zoom, -1)), [zoom, setZoom]);
  const toggleFit = useCallback(() => {
    if (fitWidth) setZoom(zoom); // mevcut ölçekte serbest moda geç
    else setFitWidth(true);
  }, [fitWidth, zoom, setZoom, setFitWidth]);

  // ---- Okuma pozisyonu ------------------------------------------------------
  useReadingPosition(pdfId, currentPage, positionReady);

  // ---- Seçim ----------------------------------------------------------------
  const clearSelection = useCallback(
    (removeRanges = false) => {
      setPopover(null);
      setSelection(null);
      if (removeRanges) window.getSelection()?.removeAllRanges();
    },
    [setSelection],
  );

  const handleSelection = useCallback(() => {
    const inner = innerRef.current;
    const detected = detectSelection();
    if (!inner || !detected) {
      setPopover(null);
      return;
    }
    const selection: ReaderSelection = {
      pdfId,
      pdfName: filename,
      pageNumber: detected.pageNumber,
      word: detected.word,
      normalizedWord: detected.normalizedWord,
      sentence: detected.sentence,
    };
    const box = inner.getBoundingClientRect();
    const half = POPOVER_WIDTH / 2 + 8;
    const x = Math.min(Math.max(detected.rect.left + detected.rect.width / 2 - box.left, half), box.width - half);
    const y = detected.rect.bottom - box.top + 8;
    void selectAndLookup(selection); // sözlük durumunu sor (zaten kayıtlı mı?)
    setPopover({ x, y, word: selection.word });
  }, [pdfId, filename]);

  const pointerDownAt = useRef<{ x: number; y: number } | null>(null);
  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      setPopover(null);
      pointerDownAt.current = { x: e.clientX, y: e.clientY };
      // pdf.js tekniği: seçim sırasında metin katmanının sonuna "taşma" önlemi
      (e.target as HTMLElement).closest(".textLayer")?.classList.add("selecting");
    },
    [],
  );

  const onPointerUp = useCallback(
    (e: React.PointerEvent) => {
      innerRef.current?.querySelectorAll(".textLayer.selecting").forEach((el) => el.classList.remove("selecting"));
      const down = pointerDownAt.current;
      const isClick = !!down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5 && e.button === 0;
      const { clientX, clientY } = e;
      // Tarayıcı seçimi pointerup'tan hemen sonra kesinleşir
      requestAnimationFrame(() => {
        // Tek tıklama: sürüklemeden, tıklanan kelimeyi seç
        if (isClick && window.getSelection()?.isCollapsed !== false) selectWordAt(clientX, clientY);
        handleSelection();
      });
    },
    [handleSelection],
  );

  // ---- Sözlük vurgusu ve görülme sayımı -----------------------------------------
  useEffect(() => {
    void useLexicon.getState().load();
  }, []);
  const lexiconReady = useLexicon((s) => s.status === "ready");

  useEffect(() => {
    if (!doc || !lexiconReady) return;
    const page = currentPage;
    // Sayfada 2,5 sn kalınca "okundu" say; hızlı kaydırmada sayılmaz
    const timer = setTimeout(async () => {
      try {
        let content = textCache.get(page);
        if (!content) {
          content = await (await doc.getPage(page)).getTextContent();
          textCache.set(page, content);
        }
        const text = content.items.map((it) => ("str" in it ? it.str : "")).join(" ");
        const counts = countLexiconWords(text, useLexicon.getState().map);
        const res = await recordPageViewAction({ pdfId, pageNumber: page, counts });
        if (res.ok && res.counted) useLexicon.getState().setSeen(res.seen);
      } catch {
        // sayım kaybı okumayı etkilemez
      }
    }, 2500);
    return () => clearTimeout(timer);
  }, [doc, lexiconReady, currentPage, pdfId, textCache]);

  // ---- Klavye --------------------------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && (e.key === "=" || e.key === "+")) {
        e.preventDefault();
        zoomIn();
      } else if (mod && e.key === "-") {
        e.preventDefault();
        zoomOut();
      } else if (mod && e.key === "0") {
        e.preventDefault();
        setFitWidth(true);
      } else if (!mod && e.key === "ArrowRight") {
        e.preventDefault();
        goToPage(currentPage + 1);
      } else if (!mod && e.key === "ArrowLeft") {
        e.preventDefault();
        goToPage(currentPage - 1);
      } else if (!mod && !e.altKey && (e.key === "s" || e.key === "S") && useReaderSelection.getState().selection) {
        e.preventDefault();
        void saveCurrentSelection();
      } else if (e.key === "Escape") {
        clearSelection(true);
      } else if (e.shiftKey && e.key.startsWith("Arrow")) {
        requestAnimationFrame(handleSelection); // klavyeyle seçim
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoomIn, zoomOut, setFitWidth, goToPage, currentPage, clearSelection, handleSelection]);

  // ---- Render --------------------------------------------------------------
  const totalPages = sizes?.length ?? 0;
  const pages: number[] = [];
  if (layout && doc) for (let i = range[0]; i <= range[1]; i++) pages.push(i);

  return (
    <div className="flex h-full flex-col">
      <ReaderToolbar
        filename={filename}
        currentPage={currentPage}
        totalPages={totalPages || 1}
        onGoToPage={goToPage}
        zoomPercent={Math.round(zoom * 100)}
        canZoomIn={zoom < MAX_ZOOM}
        canZoomOut={zoom > MIN_ZOOM}
        onZoomIn={zoomIn}
        onZoomOut={zoomOut}
        fitWidth={fitWidth}
        onToggleFitWidth={toggleFit}
      />

      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="relative min-h-0 flex-1 overflow-auto bg-reader"
        data-testid="reader-scroll"
      >
        {loadError ? (
          <div className="mx-auto max-w-md px-6 py-16">
            <EmptyState
              title="PDF açılamadı"
              description={loadError}
              action={
                <div className="flex gap-2">
                  <Button
                    onClick={() => {
                      setLoadError(null);
                      setReloadKey((k) => k + 1);
                    }}
                  >
                    Tekrar dene
                  </Button>
                  <ButtonLink href="/library" variant="ghost">
                    Kütüphaneye dön
                  </ButtonLink>
                </div>
              }
            />
          </div>
        ) : !layout || !doc ? (
          <div className="px-6 pt-6" aria-label="PDF yükleniyor" role="status">
            <div className="mx-auto aspect-[8.5/11] w-full max-w-[720px] animate-pulse rounded-[2px] bg-canvas/70 shadow-page" />
          </div>
        ) : (
          <div
            ref={innerRef}
            className="relative"
            style={{ height: layout.totalHeight, width: layout.innerWidth }}
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
          >
            {pages.map((i) => (
              <PdfPage
                key={i + 1}
                doc={doc}
                pageNumber={i + 1}
                cssScale={cssScale}
                width={layout.widths[i]}
                height={layout.heights[i]}
                top={layout.tops[i]}
                left={Math.floor((layout.innerWidth - layout.widths[i]) / 2)}
                onPageSize={onPageSize}
                textCache={textCache}
              />
            ))}
            {popover ? <SelectionPopover word={popover.word} x={popover.x} y={popover.y} /> : null}
          </div>
        )}
      </div>
    </div>
  );
}
