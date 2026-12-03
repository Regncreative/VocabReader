import { describe, expect, it } from "vitest";
import { buildMatchDeck, buildQuiz, matchScore, matchStars, quizStars, type GameWord } from "@/lib/games";
import { seededRandom } from "@/lib/learning";

const words: GameWord[] = [
  { id: "1", word: "resilient", meaning: "dayanıklı" },
  { id: "2", word: "ubiquitous", meaning: "her yerde bulunan" },
  { id: "3", word: "although", meaning: "-e rağmen" },
  { id: "4", word: "eager", meaning: "istekli" },
  { id: "5", word: "vivid", meaning: "canlı" },
  { id: "6", word: "lively", meaning: "Canlı" }, // aynı anlam (büyük/küçük harf farkı)
  { id: "7", word: "scarce", meaning: "kıt" },
];

describe("buildQuiz", () => {
  it("her soruda 4 farklı seçenek ve doğru cevap var", () => {
    const qs = buildQuiz(words, seededRandom("x"), 10);
    expect(qs.length).toBe(7);
    for (const q of qs) {
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options.map((o) => o.toLocaleLowerCase("tr-TR"))).size).toBe(4);
      const w = words.find((x) => x.id === q.vocabularyId)!;
      expect(q.prompt).toBe(q.direction === "en-tr" ? w.word : w.meaning);
      expect(q.options[q.correctIndex]).toBe(q.direction === "en-tr" ? w.meaning : w.word);
    }
  });

  it("aynı tohum aynı oyunu üretir; 4'ten az kelimede oyun yok", () => {
    expect(buildQuiz(words, seededRandom("s"))).toEqual(buildQuiz(words, seededRandom("s")));
    expect(buildQuiz(words.slice(0, 3), seededRandom("s"))).toEqual([]);
  });
});

describe("buildMatchDeck", () => {
  it("her kelime için bir kelime + bir anlam kartı; aynı anlam iki kez girmez", () => {
    const deck = buildMatchDeck(words, seededRandom("m"), 6);
    expect(deck).toHaveLength(12);
    const meanings = deck.filter((t) => t.kind === "meaning").map((t) => t.text.toLocaleLowerCase("tr-TR"));
    expect(new Set(meanings).size).toBe(6);
    for (const t of deck.filter((x) => x.kind === "word")) {
      expect(deck.some((m) => m.kind === "meaning" && m.vocabularyId === t.vocabularyId)).toBe(true);
    }
    expect(buildMatchDeck(words.slice(0, 2), seededRandom("m"))).toEqual([]);
  });
});

describe("puanlama", () => {
  it("eşleştir puanı ve yıldızlar", () => {
    expect(matchScore(6, 6, 20)).toBe(6 * 150 + 70 * 5);
    expect(matchScore(6, 40, 300)).toBe(300); // alt sınır
    expect(matchStars(6, 9)).toBe(3);
    expect(matchStars(6, 13)).toBe(2);
    expect(matchStars(6, 20)).toBe(1);
  });
  it("quiz yıldızları", () => {
    expect(quizStars(10, 10)).toBe(3);
    expect(quizStars(6, 10)).toBe(2);
    expect(quizStars(1, 10)).toBe(1);
    expect(quizStars(0, 10)).toBe(0);
  });
});

describe("longestStreak", () => {
  it("en uzun kesintisiz gün serisini bulur (ay sınırı dahil)", async () => {
    const { longestStreak } = await import("@/lib/gamification");
    expect(longestStreak(new Set())).toBe(0);
    expect(longestStreak(new Set(["2026-01-30", "2026-01-31", "2026-02-01", "2026-02-03"]))).toBe(3);
    expect(longestStreak(new Set(["2026-05-01", "2026-05-03"]))).toBe(1);
  });
});
