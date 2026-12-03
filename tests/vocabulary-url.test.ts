import { describe, expect, it } from "vitest";
import { readVocabularyParams, vocabularyHref } from "@/lib/vocabulary-url";

describe("vocabularyHref", () => {
  it("tanımsız ve boş parametreleri URL'ye yazmaz", () => {
    const params = readVocabularyParams({});
    expect(vocabularyHref(params, { word: "abc" })).toBe("/vocabulary?word=abc");
    expect(vocabularyHref({ q: "" }, {})).toBe("/vocabulary");
  });

  it("mevcut parametreleri korur, değişiklikleri uygular, null siler", () => {
    const params = readVocabularyParams({ q: "rağmen", filter: "new", word: "x" });
    expect(vocabularyHref(params, { word: null })).toBe("/vocabulary?q=ra%C4%9Fmen&filter=new");
    expect(vocabularyHref(params, { filter: "all", limit: "200" })).toBe("/vocabulary?q=ra%C4%9Fmen&limit=200&word=x");
  });

  it("dizi parametreleri yok sayar", () => {
    expect(readVocabularyParams({ q: ["a", "b"] }).q).toBeUndefined();
  });
});
