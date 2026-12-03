import { describe, expect, it } from "vitest";
import { buildChoices, formatInterval, shuffle } from "@/lib/learning";
import { applySm2, INITIAL_SM2_STATE, MIN_EASE_FACTOR, nextReviewDate, QUALITY } from "@/lib/srs/sm2";

describe("applySm2", () => {
  it("doğru cevaplarda aralık 1 → 6 → aralık×EF olarak büyür", () => {
    let s = applySm2(INITIAL_SM2_STATE, QUALITY.remembered);
    expect(s).toEqual({ easeFactor: 2.5, interval: 1, repetitions: 1 });
    s = applySm2(s, QUALITY.remembered);
    expect(s).toEqual({ easeFactor: 2.5, interval: 6, repetitions: 2 });
    s = applySm2(s, QUALITY.remembered);
    expect(s).toEqual({ easeFactor: 2.5, interval: 15, repetitions: 3 });
    s = applySm2(s, QUALITY.remembered);
    expect(s.interval).toBe(38);
  });

  it("yanlış cevap tekrar sayısını sıfırlar, aralığı 1 gün yapar ve EF'yi düşürür", () => {
    const learned = { easeFactor: 2.5, interval: 15, repetitions: 3 };
    const s = applySm2(learned, QUALITY.forgot);
    expect(s).toEqual({ easeFactor: 2.18, interval: 1, repetitions: 0 });
  });

  it("EF hiçbir zaman 1.3'ün altına inmez", () => {
    let s = INITIAL_SM2_STATE;
    for (let i = 0; i < 20; i++) s = applySm2(s, 0);
    expect(s.easeFactor).toBe(MIN_EASE_FACTOR);
  });

  it("q=5 EF'yi artırır, q=3 azaltır (standart formül)", () => {
    expect(applySm2(INITIAL_SM2_STATE, 5).easeFactor).toBe(2.6);
    expect(applySm2(INITIAL_SM2_STATE, 3).easeFactor).toBe(2.36);
  });

  it("geçersiz kaliteyi reddeder", () => {
    expect(() => applySm2(INITIAL_SM2_STATE, 6)).toThrow(RangeError);
    expect(() => applySm2(INITIAL_SM2_STATE, 2.5)).toThrow(RangeError);
  });

  it("bir sonraki tekrar tarihini gün olarak ekler", () => {
    const from = new Date("2026-01-01T10:00:00Z");
    expect(nextReviewDate(from, 6).toISOString()).toBe("2026-01-07T10:00:00.000Z");
  });
});

describe("buildChoices", () => {
  const seeded = () => {
    let x = 42;
    return () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646;
  };

  it("doğru cevap + 3 farklı yanlış seçenek döndürür", () => {
    const pool = ["dayanıklı", "her yerde", "kurul", "-e rağmen", "karar"];
    const choices = buildChoices("-e rağmen", pool, 4, seeded())!;
    expect(choices).toHaveLength(4);
    expect(choices).toContain("-e rağmen");
    expect(new Set(choices.map((c) => c.toLocaleLowerCase("tr"))).size).toBe(4);
  });

  it("cevapla aynı (harf farkı olsa da) seçenekleri yanlış seçenek yapmaz", () => {
    const choices = buildChoices("Karar", ["karar", "KARAR", "a", "b", "c"], 4, seeded())!;
    expect(choices.filter((c) => c.toLocaleLowerCase("tr") === "karar")).toHaveLength(1);
  });

  it("havuz yetersizse null döner", () => {
    expect(buildChoices("a", ["b", "c"], 4)).toBeNull();
    expect(buildChoices("a", ["b", "B", "a", ""], 4)).toBeNull();
  });

  it("shuffle elemanları korur", () => {
    expect(shuffle([1, 2, 3, 4, 5], seeded()).sort()).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("formatInterval", () => {
  it("okunabilir aralık metni üretir", () => {
    expect(formatInterval(1)).toBe("yarın");
    expect(formatInterval(6)).toBe("6 gün sonra");
    expect(formatInterval(60)).toBe("2 ay sonra");
  });
});

describe("seededRandom", () => {
  it("aynı tohum aynı diziyi, farklı tohum farklı diziyi üretir", async () => {
    const { seededRandom } = await import("@/lib/learning");
    const a = seededRandom("card-1:false");
    const b = seededRandom("card-1:false");
    const c = seededRandom("card-2:false");
    const seqA = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(seqA);
    expect([c(), c(), c()]).not.toEqual(seqA);
    expect(seqA.every((x) => x >= 0 && x < 1)).toBe(true);
  });

  it("buildChoices tohumla deterministiktir", async () => {
    const { seededRandom } = await import("@/lib/learning");
    const pool = ["a", "b", "c", "d", "e", "f"];
    expect(buildChoices("x", pool, 4, seededRandom("s"))).toEqual(buildChoices("x", pool, 4, seededRandom("s")));
  });
});
