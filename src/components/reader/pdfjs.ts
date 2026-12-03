"use client";

import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";

/**
 * pdf.js istemci yükleyicisi.
 *  - Kütüphane yalnızca okuyucu açıldığında dinamik olarak yüklenir (diğer sayfalar hafif kalır).
 *  - Worker, cmap, font ve wasm dosyaları /pdfjs altından gelir (scripts/copy-pdfjs-assets.mjs);
 *    CDN kullanılmaz → çevrimdışı çalışır.
 *  - Dosya, boyutu bilinen bir PDFDataRangeTransport ile HTTP Range istekleriyle parça parça
 *    okunur. Böylece büyük PDF'lerde yalnızca görüntülenen sayfaların verisi indirilir.
 */

type PdfjsModule = typeof import("pdfjs-dist");
let pdfjsPromise: Promise<PdfjsModule> | null = null;

export function loadPdfjs(): Promise<PdfjsModule> {
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist").then((mod) => {
      mod.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
      return mod;
    });
    pdfjsPromise.catch(() => {
      pdfjsPromise = null;
    });
  }
  return pdfjsPromise;
}

/** pdf.js'te 1 PDF birimi (pt) = 1/72 inç; CSS pikseli 1/96 inç. %100 zoom = gerçek boyut. */
export const PDF_TO_CSS_UNITS = 96 / 72;

/**
 * Yükleme görevini oluşturur. Görev hemen döner ki bileşen erken kapanırsa
 * `task.destroy()` ile yükleme iptal edilebilsin; belge `task.promise` ile beklenir.
 */
export async function createPdfLoadingTask(fileUrl: string, fileSize: number): Promise<PDFDocumentLoadingTask> {
  const pdfjs = await loadPdfjs();

  class RangeTransport extends pdfjs.PDFDataRangeTransport {
    private aborted = false;

    requestDataRange(begin: number, end: number) {
      fetch(fileUrl, { headers: { Range: `bytes=${begin}-${end - 1}` } })
        .then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const buf = new Uint8Array(await res.arrayBuffer());
          if (!this.aborted) this.onDataRange(begin, buf);
        })
        .catch((error) => {
          if (!this.aborted) console.error("[reader] PDF parçası okunamadı", error);
        });
    }

    abort() {
      this.aborted = true;
    }
  }

  const asset = (p: string) => new URL(p, window.location.origin).href;
  return pdfjs.getDocument({
    range: new RangeTransport(fileSize, null),
    disableAutoFetch: true,
    disableStream: true,
    rangeChunkSize: 256 * 1024,
    cMapUrl: asset("/pdfjs/cmaps/"),
    cMapPacked: true,
    standardFontDataUrl: asset("/pdfjs/standard_fonts/"),
    wasmUrl: asset("/pdfjs/wasm/"),
    iccUrl: asset("/pdfjs/iccs/"),
  });
}

export type { PDFDocumentProxy };
