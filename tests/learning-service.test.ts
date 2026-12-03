import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { NEW_WORDS_PER_DAY, SESSION_MAX_CARDS } from "@/lib/learning";
import { buildSessionQueue, getChoicePool, getLearningOverview } from "@/server/queries/learning";
import { recordReview } from "@/server/services/learning-service";
import { resetTables, setupTestDb, type TestDb } from "./helpers/test-db";

let t: TestDb;
let db: PrismaClient;

beforeAll(async () => {
  t = await setupTestDb();
  db = t.db;
}, 120_000);
afterAll(() => t?.cleanup());
beforeEach(async () => {
  await db.reviewLog.deleteMany();
  await resetTables(db);
});

const DAY = 86_400_000;
const at = (iso: string) => new Date(iso);
let n = 0;
const word = (w: string, data: { meaning?: string; status?: "NEW" | "LEARNING" | "LEARNED"; createdAt?: Date } = {}) =>
  db.vocabulary.create({ data: { word: w, normalizedWord: `${w}-${n++}`, ...data } });

describe("recordReview", () => {
  it("ilk doğru cevap: ilerleme oluşur, durum Öğreniliyor, 1 gün sonra tekrar, log yazılır", async () => {
    const v = await word("although");
    const now = at("2026-03-01T09:00:00");
    const r = await recordReview(db, { vocabularyId: v.id, mode: "flashcard", correct: true, now });
    expect(r).toMatchObject({ status: "LEARNING", interval: 1, wasNew: true });
    expect(r.nextReviewAt.getTime() - now.getTime()).toBe(DAY);

    const p = await db.learningProgress.findUniqueOrThrow({ where: { vocabularyId: v.id } });
    expect(p).toMatchObject({ repetitions: 1, interval: 1, easeFactor: 2.5 });
    const log = await db.reviewLog.findFirstOrThrow();
    expect(log).toMatchObject({ mode: "FLASHCARD", quality: 4, correct: true, wasNew: true, intervalAfter: 1 });
  });

  it("art arda doğru cevaplarla aralık büyür ve 21 güne ulaşınca Öğrenildi olur", async () => {
    const v = await word("resilient");
    let now = at("2026-03-01T09:00:00");
    const intervals: number[] = [];
    let status = "";
    for (let i = 0; i < 4; i++) {
      const r = await recordReview(db, { vocabularyId: v.id, mode: "en-tr", correct: true, now });
      intervals.push(r.interval);
      status = r.status;
      now = r.nextReviewAt;
    }
    expect(intervals).toEqual([1, 6, 15, 38]);
    expect(status).toBe("LEARNED");
    expect((await db.reviewLog.findMany({ where: { wasNew: true } })).length).toBe(1);
  });

  it("yanlış cevap aralığı 1 güne indirir; öğrenilmiş kelime yeniden Öğreniliyor olur", async () => {
    const v = await word("ubiquitous", { status: "LEARNED" });
    await db.learningProgress.create({
      data: { vocabularyId: v.id, interval: 40, repetitions: 4, easeFactor: 2.5, nextReviewAt: new Date() },
    });
    const r = await recordReview(db, { vocabularyId: v.id, mode: "tr-en", correct: false });
    expect(r).toMatchObject({ status: "LEARNING", interval: 1, wasNew: false });
    const p = await db.learningProgress.findUniqueOrThrow({ where: { vocabularyId: v.id } });
    expect(p).toMatchObject({ repetitions: 0, easeFactor: 2.18 });
  });

  it("olmayan kelime için hata verir ve hiçbir şey yazmaz", async () => {
    await expect(recordReview(db, { vocabularyId: "missing", mode: "flashcard", correct: true })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(await db.reviewLog.count()).toBe(0);
  });

  it("kelime silinince tekrar geçmişi de silinir", async () => {
    const v = await word("gone");
    await recordReview(db, { vocabularyId: v.id, mode: "flashcard", correct: true });
    await db.vocabulary.delete({ where: { id: v.id } });
    expect(await db.reviewLog.count()).toBe(0);
    expect(await db.learningProgress.count()).toBe(0);
  });
});

describe("buildSessionQueue", () => {
  it("önce zamanı gelen tekrarlar, sonra yeni kelimeler; öğrenilmiş ve zamanı gelmemişler hariç", async () => {
    const now = at("2026-03-10T12:00:00");
    const dueOld = await word("due-old", { status: "LEARNING" });
    const dueRecent = await word("due-recent", { status: "LEARNING" });
    const future = await word("future", { status: "LEARNING" });
    const learned = await word("learned", { status: "LEARNED" });
    const fresh = await word("fresh");
    await db.learningProgress.createMany({
      data: [
        { vocabularyId: dueOld.id, nextReviewAt: new Date(now.getTime() - 3 * DAY) },
        { vocabularyId: dueRecent.id, nextReviewAt: new Date(now.getTime() - DAY) },
        { vocabularyId: future.id, nextReviewAt: new Date(now.getTime() + DAY) },
        { vocabularyId: learned.id, nextReviewAt: new Date(now.getTime() - DAY) },
      ],
    });

    const queue = await buildSessionQueue(db, "flashcard", now);
    expect(queue.map((c) => c.word)).toEqual(["due-old", "due-recent", "fresh"]);
    expect(queue.map((c) => c.isNew)).toEqual([false, false, true]);
    expect(queue.find((c) => c.id === fresh.id)?.isNew).toBe(true);
  });

  it("test modlarında anlamı olmayan kelimeleri dışarıda bırakır", async () => {
    await word("with", { meaning: "ile" });
    await word("without");
    expect((await buildSessionQueue(db, "en-tr")).map((c) => c.word)).toEqual(["with"]);
    expect((await buildSessionQueue(db, "flashcard")).map((c) => c.word).sort()).toEqual(["with", "without"]);
  });

  it("günlük yeni kelime sınırını uygular ve bugün başlananları düşer", async () => {
    const now = at("2026-03-10T12:00:00");
    for (let i = 0; i < NEW_WORDS_PER_DAY + 5; i++) {
      await word(`w${String(i).padStart(2, "0")}`, { createdAt: new Date(now.getTime() - (100 - i) * 1000) });
    }
    let queue = await buildSessionQueue(db, "flashcard", now);
    expect(queue).toHaveLength(NEW_WORDS_PER_DAY);
    expect(queue[0].word).toBe("w00"); // en eski önce

    // Bugün 3 yeni kelime çalışıldı → sırada 7 yeni kalır (ve çalışılanlar artık "yeni" değil)
    for (const c of queue.slice(0, 3)) {
      await recordReview(db, { vocabularyId: c.id, mode: "flashcard", correct: true, now });
    }
    queue = await buildSessionQueue(db, "flashcard", now);
    expect(queue.filter((c) => c.isNew)).toHaveLength(NEW_WORDS_PER_DAY - 3);

    const overview = await getLearningOverview(db, now);
    expect(overview).toMatchObject({ introducedToday: 3, newToday: NEW_WORDS_PER_DAY - 3, reviewedToday: 3, correctToday: 3 });
  });

  it("oturum boyutunu sınırlar", async () => {
    const now = new Date();
    for (let i = 0; i < SESSION_MAX_CARDS + 5; i++) {
      const v = await word(`d${i}`, { status: "LEARNING" });
      await db.learningProgress.create({ data: { vocabularyId: v.id, nextReviewAt: new Date(now.getTime() - DAY) } });
    }
    expect(await buildSessionQueue(db, "flashcard", now)).toHaveLength(SESSION_MAX_CARDS);
  });
});

describe("getLearningOverview ve seçenek havuzu", () => {
  it("sayıları ve sıradaki tekrar zamanını verir", async () => {
    const now = at("2026-03-10T12:00:00");
    const a = await word("a", { meaning: "bir", status: "LEARNING" });
    await word("b", { meaning: "iki" });
    await word("c", { status: "LEARNED" });
    const next = new Date(now.getTime() + 2 * DAY);
    await db.learningProgress.create({ data: { vocabularyId: a.id, nextReviewAt: next } });

    const o = await getLearningOverview(db, now);
    expect(o).toMatchObject({ due: 0, newAvailable: 1, newToday: 1, learned: 1, total: 3, meaningPool: 2 });
    expect(o.nextReviewAt?.getTime()).toBe(next.getTime());
    expect(o.testable).toEqual({ due: 0, newToday: 1 });

    expect((await getChoicePool(db, "en-tr")).sort()).toEqual(["bir", "iki"]);
    expect((await getChoicePool(db, "tr-en")).sort()).toEqual(["a", "b", "c"]);
  });
});
