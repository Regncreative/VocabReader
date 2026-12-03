import { describe, expect, it } from "vitest";
import { cleanSelection, normalizeWord } from "@/lib/normalize";

describe("normalizeWord", () => {
  it("büyük/küçük harf farklarını tek anahtara indirger", () => {
    expect(normalizeWord("Although")).toBe("although");
    expect(normalizeWord("ALTHOUGH")).toBe("although");
    expect(normalizeWord("although")).toBe("although");
  });

  it("baştaki ve sondaki noktalamayı temizler", () => {
    expect(normalizeWord("although,")).toBe("although");
    expect(normalizeWord("“Although”")).toBe("although");
    expect(normalizeWord("(although).")).toBe("although");
    expect(normalizeWord("...although?!")).toBe("although");
    expect(normalizeWord("—although—")).toBe("although");
  });

  it("fazla boşlukları temizler", () => {
    expect(normalizeWord("   although   ")).toBe("although");
    expect(normalizeWord("look \n  up")).toBe("look up");
    expect(normalizeWord("look up")).toBe("look up");
  });

  it("kök bulma yapmaz: work / working / worked farklı kalır", () => {
    const keys = ["Work", "Working", "Worked"].map(normalizeWord);
    expect(new Set(keys).size).toBe(3);
  });

  it("kelime içindeki kesme ve tireyi korur, tipografik kesmeyi ASCII yapar", () => {
    expect(normalizeWord("Don’t")).toBe("don't");
    expect(normalizeWord("well-known,")).toBe("well-known");
    expect(normalizeWord("students'")).toBe("students");
  });

  it("locale'den bağımsız küçük harf kullanır (Türkçe ı/i sorunu yok)", () => {
    expect(normalizeWord("I")).toBe("i");
    expect(normalizeWord("INDEED")).toBe("indeed");
  });

  it("PDF kaynaklı görünmez karakterleri ve satır sonu tirelemesini temizler", () => {
    expect(normalizeWord("ac­knowledge")).toBe("acknowledge");
    expect(normalizeWord("acknow-\nledge")).toBe("acknowledge");
    expect(normalizeWord("﻿although​")).toBe("although");
  });

  it("geçersiz seçimler için null döner", () => {
    expect(normalizeWord("")).toBeNull();
    expect(normalizeWord("   ")).toBeNull();
    expect(normalizeWord("...")).toBeNull();
    expect(normalizeWord("1234")).toBeNull();
    expect(normalizeWord("one two three four five")).toBeNull();
    expect(normalizeWord("a".repeat(65))).toBeNull();
  });
});

describe("cleanSelection", () => {
  it("gösterim için harf büyüklüğünü korur", () => {
    expect(cleanSelection(" Although, ")).toBe("Although");
    expect(cleanSelection("“NASA”")).toBe("NASA");
  });
});
