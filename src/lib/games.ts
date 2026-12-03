/**
 * Hızlı Quiz ve Hafıza Eşleştir için saf (test edilebilir) deste kurucuları ve puanlama.
 * Rastgelelik dışarıdan verilir: sunucu ve istemci aynı tohumla aynı oyunu üretir (hydration).
 */
import { shuffleIds } from "@/lib/practice-deck";

export type GameWord = { id: string; word: string; meaning: string };

export const QUIZ_QUESTIONS = 10;
export const QUIZ_TIME_MS = 10_000;
export const QUIZ_MIN_WORDS = 4;
export const MATCH_PAIRS = 6;
export const MATCH_MIN_WORDS = 3;

export type QuizDirection = "en-tr" | "tr-en";
export type QuizQuestion = {
  id: string;
  vocabularyId: string;
  direction: QuizDirection;
  prompt: string;
  options: string[];
  correctIndex: number;
};

const norm = (s: string) => s.trim().toLocaleLowerCase("tr-TR");

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Quiz: en fazla `count` soru; her soruda 4 seçenek (doğru + 3 farklı çeldirici).
 * Yön karışık: kelime → anlam veya anlam → kelime. Aynı metne sahip seçenek tekrar etmez.
 */
export function buildQuiz(words: readonly GameWord[], random: () => number, count = QUIZ_QUESTIONS): QuizQuestion[] {
  const usable = words.filter((w) => w.word.trim() && w.meaning.trim());
  if (usable.length < QUIZ_MIN_WORDS) return [];
  const picked = shuffle(usable, random).slice(0, Math.min(count, usable.length));

  return picked.flatMap((w, qi) => {
    const direction: QuizDirection = random() < 0.5 ? "en-tr" : "tr-en";
    const answerOf = (x: GameWord) => (direction === "en-tr" ? x.meaning : x.word);
    const correct = answerOf(w);
    const seen = new Set([norm(correct)]);
    const distractors: string[] = [];
    for (const other of shuffle(usable, random)) {
      if (other.id === w.id) continue;
      const text = answerOf(other);
      if (seen.has(norm(text))) continue;
      seen.add(norm(text));
      distractors.push(text);
      if (distractors.length === 3) break;
    }
    if (distractors.length < 3) return [];
    const options = shuffle([correct, ...distractors], random);
    return [
      {
        id: `${w.id}:${qi}`,
        vocabularyId: w.id,
        direction,
        prompt: direction === "en-tr" ? w.word : w.meaning,
        options,
        correctIndex: options.indexOf(correct),
      },
    ];
  });
}

export type MatchTile = { key: string; vocabularyId: string; kind: "word" | "meaning"; text: string };

/** Eşleştirme destesi: `pairs` kelime seçilir, her biri kelime + anlam kartı olarak karıştırılır. */
export function buildMatchDeck(words: readonly GameWord[], random: () => number, pairs = MATCH_PAIRS): MatchTile[] {
  const usable = words.filter((w) => w.word.trim() && w.meaning.trim());
  // Aynı anlamlı iki kelime aynı oyuna girmesin (eşleşme belirsiz olurdu)
  const seenMeaning = new Set<string>();
  const chosen: GameWord[] = [];
  for (const w of shuffle(usable, random)) {
    if (seenMeaning.has(norm(w.meaning))) continue;
    seenMeaning.add(norm(w.meaning));
    chosen.push(w);
    if (chosen.length === pairs) break;
  }
  if (chosen.length < MATCH_MIN_WORDS) return [];
  const tiles: MatchTile[] = chosen.flatMap((w) => [
    { key: `${w.id}:w`, vocabularyId: w.id, kind: "word" as const, text: w.word },
    { key: `${w.id}:m`, vocabularyId: w.id, kind: "meaning" as const, text: w.meaning },
  ]);
  const order = shuffleIds(
    tiles.map((t) => t.key),
    random,
  );
  const byKey = new Map(tiles.map((t) => [t.key, t]));
  return order.map((k) => byKey.get(k)!);
}

/** Eşleştir puanı: çift başına 150, gereksiz hamle −25, 90 sn altı her saniye +5. */
export function matchScore(pairs: number, moves: number, seconds: number): number {
  const extraMoves = Math.max(0, moves - pairs);
  const timeBonus = Math.max(0, 90 - Math.floor(seconds)) * 5;
  return Math.max(pairs * 50, pairs * 150 - extraMoves * 25 + timeBonus);
}

export function matchStars(pairs: number, moves: number): number {
  if (moves <= pairs * 1.5) return 3;
  if (moves <= pairs * 2.2) return 2;
  return 1;
}

export function quizStars(correct: number, total: number): number {
  if (total === 0) return 0;
  const r = correct / total;
  return r >= 0.9 ? 3 : r >= 0.6 ? 2 : r > 0 ? 1 : 0;
}
