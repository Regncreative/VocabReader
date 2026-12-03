/**
 * Duplicate detection testleri — projenin en kritik davranışı.
 * Gerçek SQLite üzerinde: servis + DB kısıtları birlikte doğrulanır.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { getFilterCounts, getVocabularyDetail, searchVocabulary } from "@/server/queries/vocabulary";
import {
  deleteVocabulary,
  lookupWord,
  saveWordOccurrence,
  updateVocabulary,
  VocabularyError,
} from "@/server/services/vocabulary-service";
import { resetTables, setupTestDb, type TestDb } from "./helpers/test-db";

let t: TestDb;
let db: PrismaClient;
let pdfA: string;
let pdfB: string;

beforeAll(async () => {
  t = await setupTestDb();
  db = t.db;
}, 120_000);
afterAll(() => t?.cleanup());

beforeEach(async () => {
  await resetTables(db);
  const mk = (name: string) =>
    db.pDFDocument.create({
      data: { filename: name, filePath: `${name}.pdf`, fileHash: `hash-${name}`, fileSize: 1, totalPages: 50 },
    });
  pdfA = (await mk("A")).id;
  pdfB = (await mk("B")).id;
});

const save = (word: string, pdfId: string, pageNumber: number, sentence?: string) =>
  saveWordOccurrence(db, { word, pdfId, pageNumber, sentence });

describe("saveWordOccurrence — duplicate detection", () => {
  it("ilk kayıt kelime + karşılaşma oluşturur", async () => {
    const r = await save("Although", pdfA, 3, "Although it rained, we went out.");
    expect(r.outcome).toBe("created");
    expect(r.vocabulary).toMatchObject({ word: "Although", normalizedWord: "although", occurrenceCount: 1, status: "NEW" });
    expect(await db.vocabulary.count()).toBe(1);
  });

  it("spesifikasyon örneği: PDF A s.3 → PDF A s.18 tek kayıt, 2 karşılaşma", async () => {
    await save("Although", pdfA, 3);
    const r = await save("Although", pdfA, 18);
    expect(r.outcome).toBe("occurrence_added");
    expect(r.vocabulary.occurrenceCount).toBe(2);
    expect(await db.vocabulary.count()).toBe(1);

    const detail = await getVocabularyDetail(db, r.vocabulary.id);
    expect(detail?.firstSeen?.pageNumber).toBe(3);
    expect(detail?.seenAgain.map((s) => s.pageNumber)).toEqual([18]);
    expect(detail?.occurrenceCount).toBe(2);
  });

  it("büyük/küçük harf ve noktalama farkları aynı kayda gider", async () => {
    await save("Although", pdfA, 3);
    for (const variant of ["ALTHOUGH", "although,", "“although”", "  Although.  "]) {
      const r = await save(variant, pdfA, 4);
      expect(r.vocabulary.normalizedWord).toBe("although");
    }
    expect(await db.vocabulary.count()).toBe(1);
    // Gösterim formu ilk kayıttaki gibi kalır
    expect((await db.vocabulary.findFirstOrThrow()).word).toBe("Although");
  });

  it("aynı kelime aynı PDF'in aynı sayfasında tekrar kaydedilince hiçbir şey eklenmez", async () => {
    await save("Although", pdfA, 3);
    const r = await save("although", pdfA, 3);
    expect(r.outcome).toBe("already_recorded");
    expect(r.vocabulary.occurrenceCount).toBe(1);
    expect(await db.wordOccurrence.count()).toBe(1);
  });

  it("farklı PDF'teki karşılaşma mevcut kayda eklenir", async () => {
    await save("Although", pdfA, 3);
    const r = await save("Although", pdfB, 3);
    expect(r.outcome).toBe("occurrence_added");
    expect(r.vocabulary.occurrenceCount).toBe(2);
    expect(await db.vocabulary.count()).toBe(1);
  });

  it("kök bulma yapılmaz: work / working / worked ayrı kayıtlardır", async () => {
    await save("work", pdfA, 1);
    await save("working", pdfA, 1);
    await save("worked", pdfA, 1);
    expect(await db.vocabulary.count()).toBe(3);
  });

  it("eşzamanlı kayıtlar tek kelime kaydında birleşir", async () => {
    const variants = ["Although", "ALTHOUGH", "although", "although,", "Although!"];
    const results = await Promise.all(variants.map((w, i) => save(w, pdfA, i + 1)));
    expect(new Set(results.map((r) => r.vocabulary.id)).size).toBe(1);
    expect(await db.vocabulary.count()).toBe(1);
    expect(await db.wordOccurrence.count()).toBe(5);
    expect(results.filter((r) => r.outcome === "created")).toHaveLength(1);
  });

  it("ilk cümle örnek cümle olur; sonraki kayıtlar onu ezmez", async () => {
    await save("Although", pdfA, 3, "First sentence.");
    await save("Although", pdfA, 4, "Second sentence.");
    const v = await db.vocabulary.findFirstOrThrow({ include: { occurrences: { orderBy: { pageNumber: "asc" } } } });
    expect(v.exampleSentence).toBe("First sentence.");
    expect(v.occurrences.map((o) => o.contextSentence)).toEqual(["First sentence.", "Second sentence."]);
  });

  it("geçersiz girdileri reddeder", async () => {
    await expect(save("...", pdfA, 1)).rejects.toMatchObject({ code: "INVALID_WORD" });
    await expect(save("1234", pdfA, 1)).rejects.toMatchObject({ code: "INVALID_WORD" });
    await expect(save("word", "missing", 1)).rejects.toMatchObject({ code: "PDF_NOT_FOUND" });
    await expect(save("word", pdfA, 0)).rejects.toMatchObject({ code: "INVALID_PAGE" });
    await expect(save("word", pdfA, 51)).rejects.toMatchObject({ code: "INVALID_PAGE" });
    expect(await db.vocabulary.count()).toBe(0);
  });
});

describe("lookupWord", () => {
  it("kelimenin varlığını ve bu sayfada kayıtlı olup olmadığını bildirir", async () => {
    expect((await lookupWord(db, { word: "Although" })).vocabulary).toBeNull();
    await save("Although", pdfA, 3);
    const onPage = await lookupWord(db, { word: "ALTHOUGH,", pdfId: pdfA, pageNumber: 3 });
    expect(onPage.vocabulary?.normalizedWord).toBe("although");
    expect(onPage.recordedOnThisPage).toBe(true);
    const other = await lookupWord(db, { word: "although", pdfId: pdfA, pageNumber: 9 });
    expect(other.recordedOnThisPage).toBe(false);
  });
});

describe("updateVocabulary", () => {
  it("alanları günceller, boş metni null yapar", async () => {
    const { vocabulary } = await save("Although", pdfA, 3);
    const u = await updateVocabulary(db, vocabulary.id, {
      meaning: "  -e rağmen ",
      definition: "despite the fact that",
      partOfSpeech: "conjunction",
      status: "LEARNING",
    });
    expect(u).toMatchObject({ meaning: "-e rağmen", partOfSpeech: "conjunction", status: "LEARNING" });
    const cleared = await updateVocabulary(db, vocabulary.id, { meaning: "", partOfSpeech: "" });
    expect(cleared.meaning).toBeNull();
    expect(cleared.partOfSpeech).toBeNull();
    expect(cleared.definition).toBe("despite the fact that");
  });

  it("geçersiz değerleri reddeder", async () => {
    const { vocabulary } = await save("Although", pdfA, 3);
    await expect(updateVocabulary(db, vocabulary.id, { status: "DONE" })).rejects.toBeInstanceOf(VocabularyError);
    await expect(updateVocabulary(db, vocabulary.id, { partOfSpeech: "thing" })).rejects.toBeInstanceOf(VocabularyError);
    await expect(updateVocabulary(db, vocabulary.id, { meaning: "x".repeat(301) })).rejects.toBeInstanceOf(VocabularyError);
    await expect(updateVocabulary(db, "missing", { meaning: "a" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("deleteVocabulary", () => {
  it("kelimeyi ve karşılaşmalarını siler, PDF'lere dokunmaz", async () => {
    const { vocabulary } = await save("Although", pdfA, 3);
    await save("Although", pdfB, 7);
    expect(await deleteVocabulary(db, vocabulary.id)).toBe(true);
    expect(await db.wordOccurrence.count()).toBe(0);
    expect(await db.pDFDocument.count()).toBe(2);
    expect(await deleteVocabulary(db, vocabulary.id)).toBe(false);
  });
});

describe("searchVocabulary ve filtreler", () => {
  beforeEach(async () => {
    const a = await save("Although", pdfA, 3);
    await updateVocabulary(db, a.vocabulary.id, { meaning: "-e rağmen", status: "LEARNED" });
    const b = await save("resilient", pdfA, 5);
    await updateVocabulary(db, b.vocabulary.id, { meaning: "dayanıklı", status: "LEARNING" });
    await save("ubiquitous", pdfB, 2);
  });

  it("kelimede ve anlamda arar", async () => {
    expect((await searchVocabulary(db, { query: "RESIL" })).items.map((i) => i.word)).toEqual(["resilient"]);
    expect((await searchVocabulary(db, { query: "rağmen" })).items.map((i) => i.word)).toEqual(["Although"]);
    expect((await searchVocabulary(db, { query: "" })).total).toBe(3);
  });

  it("duruma göre filtreler ve ilk görüldüğü yeri verir", async () => {
    expect((await searchVocabulary(db, { filter: "new" })).items.map((i) => i.word)).toEqual(["ubiquitous"]);
    expect((await searchVocabulary(db, { filter: "learned" })).items.map((i) => i.word)).toEqual(["Although"]);
    const item = (await searchVocabulary(db, { filter: "learning" })).items[0];
    expect(item.firstSeen).toEqual({ pageNumber: 5, filename: "A" });
  });

  it("tekrar zamanı gelenleri filtreler", async () => {
    const v = await db.vocabulary.findFirstOrThrow({ where: { normalizedWord: "resilient" } });
    await db.learningProgress.create({ data: { vocabularyId: v.id, nextReviewAt: new Date(Date.now() - 1000) } });
    const w = await db.vocabulary.findFirstOrThrow({ where: { normalizedWord: "although" } });
    await db.learningProgress.create({ data: { vocabularyId: w.id, nextReviewAt: new Date(Date.now() + 86_400_000) } });
    expect((await searchVocabulary(db, { filter: "due" })).items.map((i) => i.word)).toEqual(["resilient"]);
    expect(await getFilterCounts(db)).toEqual({ all: 3, new: 1, learning: 1, learned: 1, due: 1, forgettable: 0 });
    await db.vocabulary.update({ where: { id: v.id }, data: { isForgettable: true } });
    expect((await searchVocabulary(db, { filter: "forgettable" })).items.map((i) => i.word)).toEqual(["resilient"]);
  });

  it("limit uygular ama toplamı doğru verir", async () => {
    const r = await searchVocabulary(db, { limit: 2 });
    expect(r.items).toHaveLength(2);
    expect(r.total).toBe(3);
  });
});

describe("saveWordOccurrence — çeviriyle kaydetme", () => {
  it("yeni kelimeyi seçilen Türkçe karşılık ve kelime türüyle kaydeder", async () => {
    const r = await saveWordOccurrence(db, {
      word: "Although",
      pdfId: pdfA,
      pageNumber: 3,
      meaning: "  rağmen ",
      partOfSpeech: "conjunction",
    });
    expect(r.vocabulary).toMatchObject({ meaning: "rağmen", partOfSpeech: "conjunction" });
  });

  it("mevcut kelimenin elle girilmiş anlamını ezmez, boşsa doldurur", async () => {
    await save("Although", pdfA, 3);
    const filled = await saveWordOccurrence(db, { word: "although", pdfId: pdfA, pageNumber: 4, meaning: "rağmen" });
    expect(filled.vocabulary.meaning).toBe("rağmen");
    const kept = await saveWordOccurrence(db, { word: "although", pdfId: pdfA, pageNumber: 5, meaning: "karşın" });
    expect(kept.vocabulary.meaning).toBe("rağmen");
  });

  it("geçersiz kelime türünü yok sayar", async () => {
    const r = await saveWordOccurrence(db, { word: "work", pdfId: pdfA, pageNumber: 1, partOfSpeech: "thing" });
    expect(r.vocabulary.partOfSpeech).toBeNull();
  });
});
