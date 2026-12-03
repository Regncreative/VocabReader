import { describe, expect, it } from "vitest";
import {
  computeLayout,
  currentPageIndex,
  PAD_X,
  PAD_Y,
  PAGE_GAP,
  pageIndexAt,
  scrollTopForPage,
  visibleRange,
} from "@/lib/reader-layout";

const letter = { width: 612, height: 792 };
const sizes = Array.from({ length: 100 }, () => letter);

describe("computeLayout", () => {
  it("sayfaları boşluklarla alt alta dizer", () => {
    const l = computeLayout(sizes.slice(0, 3), 1, 800);
    expect(l.tops).toEqual([PAD_Y, PAD_Y + 792 + PAGE_GAP, PAD_Y + 2 * (792 + PAGE_GAP)]);
    expect(l.totalHeight).toBe(PAD_Y * 2 + 3 * 792 + 2 * PAGE_GAP);
    expect(l.innerWidth).toBe(800);
  });

  it("zoom ile genişleyen sayfa için yatay alan açar", () => {
    const l = computeLayout([letter], 2, 800);
    expect(l.widths[0]).toBe(1224);
    expect(l.innerWidth).toBe(1224 + PAD_X * 2);
  });

  it("farklı boyutlu sayfaları destekler", () => {
    const l = computeLayout([letter, { width: 792, height: 612 }], 1, 500);
    expect(l.heights).toEqual([792, 612]);
    expect(l.tops[1]).toBe(PAD_Y + 792 + PAGE_GAP);
  });
});

describe("konum hesapları", () => {
  const l = computeLayout(sizes, 1, 800);
  const pageStride = 792 + PAGE_GAP;

  it("pageIndexAt ikili aramayla doğru sayfayı bulur", () => {
    expect(pageIndexAt(l, 0)).toBe(0);
    expect(pageIndexAt(l, PAD_Y + pageStride * 10 + 5)).toBe(10);
    expect(pageIndexAt(l, 1e9)).toBe(99);
  });

  it("visibleRange yalnızca görünür sayfaları + overscan döndürür", () => {
    const top = scrollTopForPage(l, 50);
    const [a, b] = visibleRange(l, top, 900, 1);
    expect(a).toBe(48);
    expect(b).toBeLessThanOrEqual(52);
    expect(b - a).toBeLessThan(6);
  });

  it("currentPageIndex sayfaya gidildiğinde o sayfayı verir", () => {
    for (const p of [0, 1, 17, 63]) {
      expect(currentPageIndex(l, scrollTopForPage(l, p), 900)).toBe(p);
    }
  });

  it("belgenin sonunda son sayfayı verir", () => {
    expect(currentPageIndex(l, l.totalHeight - 900, 900)).toBe(99);
  });
});
