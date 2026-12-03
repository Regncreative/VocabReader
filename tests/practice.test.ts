import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { nextRound, requeue, shuffleIds } from "@/lib/practice-deck";
import { getPracticeCounts, getPracticeDeck, recordPracticeAnswer } from "@/server/services/practice-service";
import { resetTables, setupTestDb, type TestDb } from "./helpers/test-db";

describe("deste yardımcıları", () => {
  const seeded = () => {
    let x = 7;
    return () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646;
  };

  it("karıştırma elemanları korur", () => {
    expect(shuffleIds(["a", "b", "c", "d"], seeded()).sort()).toEqual(["a", "b", "c", "d"]);
  });

  it("yeni tur önceki kartla başlamaz", () => {
    for (let i = 0; i < 50; i++) {
      const round = nextRound(["a", "b", "c"], "a");
      expect(round[0]).not.toBe("a");
      expect(round.slice().sort()).toEqual(["a", "b", "c"]);
    }
  });

  it("bilinemeyen kartı birkaç kart ileriye koyar", () => {
    expect(requeue(["b", "c", "d", "e", "f"], "a")).toEqual(["b", "c", "d", "a", "e", "f"]);
    expect(requeue(["b"], "a")).toEqual(["b", "a"]);
    expect(requeue(["a", "b", "c"], "a")).toEqual(["b", "c", "a"]);
  });
});

describe("recordPracticeAnswer", () => {
  let t: TestDb;
  let db: PrismaClient;
  let n = 0;
  const word = (w: string) => db.vocabulary.create({ data: { word: w, normalizedWord: `${w}-${n++}`, meaning: "x" } });

  beforeAll(async () => {
    t = await setupTestDb();
    db = t.db;
  }, 120_000);
  afterAll(() => t?.cleanup());
  beforeEach(() => resetTables(db));

  it("Sınırsız Test'te 'bilemedim' kelimeyi Forgettable Words'e ekler ve sayacı artırır", async () => {
    const v = await word("although");
    const r1 = await recordPracticeAnswer(db, { vocabularyId: v.id, known: false, game: "flip" });
    expect(r1).toEqual({ isForgettable: true, forgottenCount: 1, points: 0 });
    const r2 = await recordPracticeAnswer(db, { vocabularyId: v.id, known: false, game: "flip" });
    expect(r2.forgottenCount).toBe(2);
    expect((await db.vocabulary.findUniqueOrThrow({ where: { id: v.id } })).lastForgottenAt).not.toBeNull();
  });

  it("Sınırsız Test'te 'bildim' listeyi değiştirmez", async () => {
    const v = await word("resilient");
    await recordPracticeAnswer(db, { vocabularyId: v.id, known: false, game: "flip" });
    const r = await recordPracticeAnswer(db, { vocabularyId: v.id, known: true, game: "flip" });
    expect(r.isForgettable).toBe(true);
  });

  it("Forgettable Words'te 'bildim' kelimeyi listeden çıkarır, 'bilemedim' tutar", async () => {
    const v = await word("ubiquitous");
    await recordPracticeAnswer(db, { vocabularyId: v.id, known: false, game: "flip" });
    expect((await recordPracticeAnswer(db, { vocabularyId: v.id, known: false, game: "forgettable" })).isForgettable).toBe(true);
    expect((await recordPracticeAnswer(db, { vocabularyId: v.id, known: true, game: "forgettable" })).isForgettable).toBe(false);
  });

  it("desteler ve sayılar doğru", async () => {
    const a = await word("a");
    await word("b");
    await recordPracticeAnswer(db, { vocabularyId: a.id, known: false, game: "flip" });
    expect((await getPracticeDeck(db, "flip")).length).toBe(2);
    expect((await getPracticeDeck(db, "forgettable")).map((c) => c.word)).toEqual(["a"]);
    expect(await getPracticeCounts(db)).toEqual({ all: 2, forgettable: 1, withMeaning: 2, missingMeaning: 0 });
  });

  it("olmayan kelime için anlaşılır hata verir", async () => {
    await expect(recordPracticeAnswer(db, { vocabularyId: "missing", known: false, game: "flip" })).rejects.toThrow(
      "Kelime bulunamadı",
    );
  });
});

describe("oyunlaştırma kuralları", () => {
  it("seviye eğrisi: 0, 100, 300, 600…", async () => {
    const { levelInfo, xpForLevel } = await import("@/lib/gamification");
    expect([1, 2, 3, 4].map(xpForLevel)).toEqual([0, 100, 300, 600]);
    expect(levelInfo(0)).toMatchObject({ level: 1, xpIntoLevel: 0, xpForNext: 100 });
    expect(levelInfo(150)).toMatchObject({ level: 2, xpIntoLevel: 50, xpForNext: 200, progress: 0.25 });
  });

  it("seri: bugünden ya da dünden geriye kesintisiz günler", async () => {
    const { computeStreak, dayKey } = await import("@/lib/gamification");
    const now = new Date(2026, 11, 10, 15);
    const d = (offset: number) => dayKey(new Date(2026, 11, 10 + offset));
    expect(computeStreak(new Set([d(0), d(-1), d(-2), d(-4)]), now)).toEqual({ streak: 3, activeToday: true });
    expect(computeStreak(new Set([d(-1), d(-2)]), now)).toEqual({ streak: 2, activeToday: false });
    expect(computeStreak(new Set([d(-3)]), now)).toEqual({ streak: 0, activeToday: false });
  });

  it("quiz puanı hıza ve seriye göre artar, yanlışta 0", async () => {
    const { quizPoints, quizXp } = await import("@/lib/gamification");
    expect(quizPoints(false, 9000, 10000, 3)).toBe(0);
    expect(quizPoints(true, 10000, 10000, 0)).toBe(900);
    expect(quizPoints(true, 0, 10000, 0)).toBe(500);
    expect(quizPoints(true, 10000, 10000, 10)).toBe(1000);
    expect([quizXp(0), quizXp(500), quizXp(1000)]).toEqual([0, 10, 20]);
  });
});

describe("XP, skorlar ve otomatik anlam", () => {
  let t: TestDb;
  let db: PrismaClient;
  beforeAll(async () => {
    t = await setupTestDb();
    db = t.db;
  }, 120_000);
  afterAll(() => t?.cleanup());
  beforeEach(async () => {
    await db.gameScore.deleteMany();
    await db.translationCache.deleteMany();
    await resetTables(db);
  });

  it("cevaplar XP olarak toplanır; puan sunucuda sınırlandırılır", async () => {
    const { getPlayerStats } = await import("@/server/services/practice-service");
    const v = await db.vocabulary.create({ data: { word: "a", normalizedWord: "a", meaning: "x" } });
    await recordPracticeAnswer(db, { vocabularyId: v.id, known: true, game: "quiz", points: 99999 });
    await recordPracticeAnswer(db, { vocabularyId: v.id, known: true, game: "flip" });
    await recordPracticeAnswer(db, { vocabularyId: v.id, known: false, game: "quiz", points: 700 });
    const stats = await getPlayerStats(db);
    expect(stats.xp).toBe(35); // quiz en fazla 25 XP + flip 10 XP, yanlış 0
    expect(stats.xpToday).toBe(35);
    expect(stats).toMatchObject({ streak: 1, activeToday: true, level: 1 });
  });

  it("en iyi skoru bildirir", async () => {
    const { saveGameScore, getPlayerStats } = await import("@/server/services/practice-service");
    const base = { game: "quiz" as const, correct: 8, total: 10, bestCombo: 5, durationMs: 60000 };
    expect((await saveGameScore(db, { ...base, score: 5000 })).isBest).toBe(true);
    expect(await saveGameScore(db, { ...base, score: 4000 })).toEqual({ isBest: false, previousBest: 5000 });
    expect((await saveGameScore(db, { ...base, score: 6000 })).isBest).toBe(true);
    const stats = await getPlayerStats(db);
    expect(stats.bestScores.quiz).toBe(6000);
    expect(stats.playCounts.quiz).toBe(3);
  });

  it("anlamı boş kelimeleri çeviriyle doldurur, dolu olanlara dokunmaz", async () => {
    const { fillMissingMeanings } = await import("@/server/services/translation-service");
    await db.vocabulary.create({ data: { word: "although", normalizedWord: "although" } });
    await db.vocabulary.create({ data: { word: "work", normalizedWord: "work", meaning: "iş" } });
    const provider = {
      id: "fake",
      name: "Fake",
      lookup: async (w: string) => ({ meaning: w === "although" ? "rağmen" : "?", alternatives: [], partOfSpeech: "conjunction", source: "fake" }),
    };
    expect(await fillMissingMeanings(db, { provider, delayMs: 0 })).toEqual({ filled: 1, failed: 0, remaining: 0, unavailable: false });
    const rows = await db.vocabulary.findMany({ orderBy: { word: "asc" } });
    expect(rows.map((r) => [r.word, r.meaning, r.partOfSpeech])).toEqual([
      ["although", "rağmen", "conjunction"],
      ["work", "iş", null],
    ]);
  });

  it("geçici hata (429) olursa bir kez daha dener", async () => {
    const { fillMissingMeanings } = await import("@/server/services/translation-service");
    await db.vocabulary.create({ data: { word: "eager", normalizedWord: "eager" } });
    let calls = 0;
    const provider = {
      id: "flaky",
      name: "Flaky",
      lookup: async () => {
        calls++;
        if (calls === 1) throw new Error("HTTP 429");
        return { meaning: "istekli", alternatives: [], partOfSpeech: "adjective", source: "flaky" };
      },
    };
    expect(await fillMissingMeanings(db, { provider, delayMs: 0 })).toEqual({ filled: 1, failed: 0, remaining: 0, unavailable: false });
    expect(calls).toBe(2);
  });
});
