import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { findInLexicon, highlightAlpha, lexiconCandidates, tokenize } from "@/lib/lexicon";
import {
  hintMask,
  isCorrectAnswer,
  isCorrectOrder,
  letterFeedback,
  makeCloze,
  sentenceWords,
  spellPoints,
} from "@/lib/write-games";
import { parseDetails, parseDetection } from "@/server/dictionary/google";
import { resetTables, setupTestDb, type TestDb } from "./helpers/test-db";

describe("lexicon", () => {
  it("kelimeleri konumlarıyla bulur", () => {
    expect(tokenize("Don't stop—well-known, ok.").map((t) => t.text)).toEqual(["Don't", "stop", "well-known", "ok"]);
  });

  it("çekimli biçimden taban biçime adaylar üretir", () => {
    const has = (token: string, base: string) => lexiconCandidates(token).includes(base);
    expect(has("works", "work")).toBe(true);
    expect(has("studies", "study")).toBe(true);
    expect(has("stopped", "stop")).toBe(true);
    expect(has("used", "use")).toBe(true);
    expect(has("making", "make")).toBe(true);
    expect(has("running", "run")).toBe(true);
    expect(has("John's", "john")).toBe(true);
    const lex = new Map([["abandon", 3]]);
    expect(findInLexicon("Abandoned", lex)).toEqual({ key: "abandon", value: 3 });
    expect(findInLexicon("cat", lex)).toBeNull();
  });

  it("vurgu opaklığı: 10'a kadar tam, 500'de sıfır, arada azalır", () => {
    expect(highlightAlpha(0)).toBe(0.5);
    expect(highlightAlpha(10)).toBe(0.5);
    expect(highlightAlpha(500)).toBe(0);
    expect(highlightAlpha(900)).toBe(0);
    const a = highlightAlpha(20);
    const b = highlightAlpha(100);
    const c = highlightAlpha(400);
    expect(a).toBeLessThan(0.5);
    expect(b).toBeLessThan(a);
    expect(c).toBeLessThan(b);
    expect(c).toBeGreaterThan(0);
  });
});

describe("yazma oyunları", () => {
  it("cevap karşılaştırma ve ipucu", () => {
    expect(isCorrectAnswer("  Abandon ", "abandon")).toBe(true);
    expect(isCorrectAnswer("abandon", "abandoned", "abandon")).toBe(true);
    expect(isCorrectAnswer("", "x")).toBe(false);
    expect(hintMask("well-known", 3).join("")).toBe("wel_-_____");
    expect(spellPoints(0, 1)).toBe(15);
    expect(spellPoints(2, 1)).toBe(7);
    expect(spellPoints(0, 2)).toBe(8);
    expect(spellPoints(5, 2)).toBe(3);
  });

  it("harf geri bildirimi (Wordle kuralları)", () => {
    expect(letterFeedback("tset", "test")).toEqual(["hit", "near", "near", "hit"]);
    expect(letterFeedback("aaaa", "abcd")).toEqual(["hit", "miss", "miss", "miss"]);
  });

  it("boşluk doldur: çekimli biçimi bulur", () => {
    expect(makeCloze("They abandoned the plan.", "abandon")).toEqual({ before: "They ", answer: "abandoned", after: " the plan." });
    expect(makeCloze("Nothing here.", "abandon")).toBeNull();
  });

  it("cümle kur: kelimeler ve sıra kontrolü", () => {
    expect(sentenceWords("I love books.")).toEqual(["I", "love", "books"]);
    expect(sentenceWords("Hi there")).toBeNull();
    expect(isCorrectOrder(["i", "LOVE", "books"], ["I", "love", "books"])).toBe(true);
    expect(isCorrectOrder(["love", "I", "books"], ["I", "love", "books"])).toBe(false);
  });
});

describe("Google yanıt ayrıştırma", () => {
  it("dil tespiti", () => {
    expect(parseDetection([[["rüzgâr", "zentrova"]], null, "sk"])).toEqual({ language: "sk", translation: "rüzgâr" });
  });
  it("tanım ve örnekler", () => {
    const json: unknown[] = [];
    json[12] = [["adjective", [["able to recover quickly", "id", "babies are far more resilient than parents"]]]];
    json[13] = [[["a shoe with <b>resilient</b> cushioning"]]];
    expect(parseDetails(json)).toEqual({
      definition: "able to recover quickly",
      examples: ["babies are far more resilient than parents", "a shoe with resilient cushioning"],
    });
  });
});

describe("Oxford 3000, görülme sayımı, İngilizce denetimi, örnek cümleler", () => {
  let t: TestDb;
  let db: PrismaClient;

  beforeAll(async () => {
    t = await setupTestDb();
    db = t.db;
  });
  afterAll(async () => t.cleanup());
  beforeEach(async () => {
    await db.sentenceTranslation.deleteMany();
    await db.gameScore.deleteMany();
    await resetTables(db);
  });

  it("listeyi yükler; var olan kelimeyi tekrar eklemez, yalnızca boş alanlarını doldurur", async () => {
    const { importWordList, OXFORD_3000, deleteAllVocabulary } = await import("@/server/services/wordlist-service");
    expect(OXFORD_3000.length).toBeGreaterThan(3500);
    await db.vocabulary.create({ data: { word: "Abandon", normalizedWord: "abandon", meaning: "bırakmak" } });
    const r = await importWordList(db, [
      { word: "abandon", meaning: "terk etmek", partOfSpeech: "verb", cefr: "b2" },
      { word: "dog", meaning: "köpek", partOfSpeech: "noun", cefr: "a1" },
      { word: "Dog", meaning: "x", partOfSpeech: null, cefr: null },
    ]);
    expect(r).toEqual({ added: 1, updated: 1, skipped: 0 });
    const rows = await db.vocabulary.findMany({ orderBy: { normalizedWord: "asc" } });
    expect(rows.map((v) => [v.normalizedWord, v.meaning, v.cefr, v.origin])).toEqual([
      ["abandon", "bırakmak", "b2", "pdf"],
      ["dog", "köpek", "a1", "oxford3000"],
    ]);
    expect(await deleteAllVocabulary(db)).toEqual({ deleted: 2 });
  });

  it("sayfa günde bir kez sayılır ve görülme sayısı artar", async () => {
    const { recordPageView } = await import("@/server/services/exposure-service");
    const pdf = await db.pDFDocument.create({
      data: { filename: "a.pdf", filePath: "a.pdf", fileHash: "h", fileSize: 1, totalPages: 3 },
    });
    await db.vocabulary.create({ data: { word: "dog", normalizedWord: "dog" } });
    const now = new Date(2026, 0, 5, 10);
    const first = await recordPageView(db, { pdfId: pdf.id, pageNumber: 1, counts: { dog: 3, unknownword: 2 }, now });
    expect(first).toEqual({ counted: true, seen: { dog: 3 } });
    expect(await recordPageView(db, { pdfId: pdf.id, pageNumber: 1, counts: { dog: 3 }, now })).toEqual({ counted: false, seen: {} });
    const nextDay = new Date(2026, 0, 6, 10);
    expect(await recordPageView(db, { pdfId: pdf.id, pageNumber: 1, counts: { dog: 500 }, now: nextDay })).toEqual({
      counted: true,
      seen: { dog: 103 }, // sayfa başına en fazla 100
    });
  });

  it("İngilizce olmayan kelimeyi ayırt eder", async () => {
    const { checkEnglish } = await import("@/server/services/english-check");
    const provider = {
      id: "fake",
      name: "Fake",
      lookup: async () => null,
      detect: async (w: string) => (w === "zentrova" ? { language: "sk", translation: "rüzgâr" } : { language: "en", translation: "kedi" }),
    };
    expect(await checkEnglish(db, "abandoned", { provider })).toBe("english"); // Oxford listesinde (çekimli)
    expect(await checkEnglish(db, "Zentrova", { provider })).toBe("not_english");
    expect(await checkEnglish(db, "merhabaç", { provider })).toBe("not_english");
    expect(await checkEnglish(db, "zebroid", { provider })).toBe("english");
    expect(await checkEnglish(db, "zebroid", { provider: null })).toBe("unknown");
    // Dil tespiti erişilemese bile: servis kelimeyi tanımıyorsa eklenmez
    expect(await checkEnglish(db, "Zentrova", { provider: null, translation: { status: "not_found" } })).toBe("not_english");
    expect(
      await checkEnglish(db, "Zentrova", { provider: null, translation: { status: "unavailable", reason: "offline" } }),
    ).toBe("unknown");
  });

  it("örnek cümle getirir ve cümle kartı üretir", async () => {
    const { fillMissingExamples, getSentenceCards, translateSentences, sentenceKey } = await import(
      "@/server/services/sentence-service"
    );
    await db.vocabulary.create({ data: { word: "abandon", normalizedWord: "abandon", meaning: "terk etmek" } });
    const provider = {
      id: "fake",
      name: "Fake",
      lookup: async () => null,
      details: async () => ({ definition: "to leave", examples: ["They abandoned the old car quickly."] }),
      translateSentence: async () => "Eski arabayı hızla terk ettiler.",
    };
    expect(await fillMissingExamples(db, { provider, delayMs: 0 })).toEqual({ filled: 1, failed: 0, unavailable: false });
    const cards = await getSentenceCards(db);
    expect(cards).toHaveLength(1);
    expect(cards[0].sentence).toBe("They abandoned the old car quickly.");
    expect((await import("@/server/services/sentence-service")).prettySentence("the plan failed")).toBe("The plan failed.");
    const tr = await translateSentences(db, [cards[0].sentence], { provider, delayMs: 0 });
    expect(tr.get(sentenceKey(cards[0].sentence))).toBe("Eski arabayı hızla terk ettiler.");
    // ikinci çağrı önbellekten (sağlayıcı yokken de)
    const cached = await translateSentences(db, [cards[0].sentence], { provider: null });
    expect(cached.size).toBe(1);
  });
});
