/**
 * Sürekli kaydırmalı PDF okuyucunun yerleşim hesapları (saf, test edilebilir).
 * Sayfalar mutlak konumlanır; yalnızca görünür aralıktaki sayfalar DOM'a eklenir.
 */

export const PAGE_GAP = 16;
export const PAD_Y = 24;
export const PAD_X = 24;

export type PageSize = { width: number; height: number }; // PDF birimi (scale = 1)

export type ReaderLayout = {
  tops: number[];
  widths: number[];
  heights: number[];
  totalHeight: number;
  /** İçerik genişliği: en geniş sayfa + kenar boşlukları, en az konteyner genişliği */
  innerWidth: number;
};

export function computeLayout(sizes: PageSize[], cssScale: number, containerWidth: number): ReaderLayout {
  const tops: number[] = new Array(sizes.length);
  const widths: number[] = new Array(sizes.length);
  const heights: number[] = new Array(sizes.length);
  let y = PAD_Y;
  let maxWidth = 0;
  for (let i = 0; i < sizes.length; i++) {
    const w = Math.floor(sizes[i].width * cssScale);
    const h = Math.floor(sizes[i].height * cssScale);
    tops[i] = y;
    widths[i] = w;
    heights[i] = h;
    y += h + PAGE_GAP;
    if (w > maxWidth) maxWidth = w;
  }
  const totalHeight = sizes.length ? y - PAGE_GAP + PAD_Y : 0;
  const innerWidth = Math.max(containerWidth, maxWidth + PAD_X * 2);
  return { tops, widths, heights, totalHeight, innerWidth };
}

/** y konumunu içeren (ya da y'den önceki son) sayfanın 0 tabanlı indeksi. */
export function pageIndexAt(layout: ReaderLayout, y: number): number {
  const { tops } = layout;
  if (tops.length === 0) return 0;
  let lo = 0;
  let hi = tops.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (tops[mid] <= y) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Görünür sayfa aralığı (0 tabanlı, iki uç dahil), her iki yönde `overscan` sayfa fazlasıyla. */
export function visibleRange(
  layout: ReaderLayout,
  scrollTop: number,
  viewportHeight: number,
  overscan = 1,
): [number, number] {
  const n = layout.tops.length;
  if (n === 0) return [0, -1];
  const first = pageIndexAt(layout, scrollTop);
  const last = pageIndexAt(layout, scrollTop + viewportHeight);
  return [Math.max(0, first - overscan), Math.min(n - 1, last + overscan)];
}

/**
 * "Şu an okunan sayfa": görünür alanın üst üçte birindeki sayfa. Belgenin sonuna
 * kaydırıldığında son sayfa sayılır.
 */
export function currentPageIndex(layout: ReaderLayout, scrollTop: number, viewportHeight: number): number {
  const n = layout.tops.length;
  if (n === 0) return 0;
  if (scrollTop + viewportHeight >= layout.totalHeight - 2) return n - 1;
  return pageIndexAt(layout, scrollTop + viewportHeight / 3);
}

/** Sayfayı görünür alanın tepesine getirmek için gereken scrollTop. */
export function scrollTopForPage(layout: ReaderLayout, index: number): number {
  const i = Math.min(Math.max(0, index), layout.tops.length - 1);
  return Math.max(0, (layout.tops[i] ?? 0) - PAD_Y / 2);
}
