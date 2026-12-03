/**
 * Oyunlaştırma kuralları (saf, istemci + sunucu): XP, seviye, seri (streak), puanlama.
 */

export const GAMES = ["flip", "quiz", "match", "forgettable", "spell", "cloze", "builder"] as const;
export type GameId = (typeof GAMES)[number];

export function parseGame(value: unknown): GameId | null {
  if (value === "all") return "flip"; // eski bağlantılar
  return GAMES.includes(value as GameId) ? (value as GameId) : null;
}

export const GAME_INFO: Record<GameId, { title: string; tagline: string; description: string; href: string }> = {
  flip: {
    title: "Kart Çevir",
    tagline: "Sınırsız",
    description: "Kelime önde, anlam arkada. Kartı çevir, bildin mi bilemedin mi söyle. Sonsuz döngü.",
    href: "/learning/practice?game=flip",
  },
  quiz: {
    title: "Hızlı Quiz",
    tagline: "10 soru · süreli",
    description: "Her soruya 10 saniye. Ne kadar hızlı, o kadar çok puan. Seriyi bozma!",
    href: "/learning/quiz",
  },
  match: {
    title: "Hafıza Eşleştir",
    tagline: "6 çift",
    description: "Kartları çevir, kelimeyi anlamıyla eşleştir. En az hamlede bitirmeye çalış.",
    href: "/learning/match",
  },
  forgettable: {
    title: "Forgettable Words",
    tagline: "Bilemediklerin",
    description: "Yalnızca bilemediğin kelimeler. Bildiğin listeden çıkar; listeyi sıfırla.",
    href: "/learning/practice?game=forgettable",
  },
  spell: {
    title: "Yaz Bakalım",
    tagline: "Klavye · 10 kelime",
    description: "Türkçesini gör, İngilizcesini klavyeyle yaz. Harf ipucu al, iki deneme hakkın var.",
    href: "/learning/spell",
  },
  cloze: {
    title: "Boşluk Doldur",
    tagline: "Cümle · 10 soru",
    description: "Cümledeki eksik kelimeyi yaz. Kelimeyi gerçek cümle içinde hatırla.",
    href: "/learning/cloze",
  },
  builder: {
    title: "Cümle Kur",
    tagline: "Çeviri · 8 cümle",
    description: "Türkçe cümleyi gör, İngilizce kelimeleri doğru sıraya diz ya da yazarak kur.",
    href: "/learning/builder",
  },
};

/** Oyun renkleri (kartlar, ikonlar) */
export const GAME_TONE: Record<GameId, string> = {
  flip: "bg-game-b",
  quiz: "bg-game-d",
  match: "bg-game-c",
  forgettable: "bg-game-a",
  spell: "bg-[#4f7cff]",
  cloze: "bg-[#e0559b]",
  builder: "bg-[#0e9f6e]",
};

/** XP kuralları (oyun skoru ayrıdır; XP seviye/günlük hedef içindir) */
export const XP = {
  flipCorrect: 10,
  matchPair: 15,
  writeCorrect: 15,
  builderCorrect: 20,
  reviewCorrect: 10,
  /** Tek cevaptan alınabilecek en fazla XP */
  maxPerAnswer: 25,
} as const;

/** Quiz skoru (500–1000) → XP (10–20): hızlı ve serili cevap biraz daha fazla XP getirir. */
export function quizXp(points: number): number {
  return points > 0 ? Math.round(points / 50) : 0;
}

const QUIZ_MAX_POINTS = 1000;

export const DAILY_XP_GOAL = 150;

/** Hızlı Quiz puanı: doğruysa 500 + kalan süreye göre 0–400 + seri bonusu (en fazla 100). */
export function quizPoints(correct: boolean, timeLeftMs: number, totalMs: number, streakBefore: number): number {
  if (!correct) return 0;
  const speed = Math.max(0, Math.min(1, timeLeftMs / totalMs));
  const bonus = Math.min(streakBefore, 4) * 25;
  return Math.min(QUIZ_MAX_POINTS, Math.round(500 + 400 * speed + bonus));
}

/** Seviye n'e ulaşmak için gereken toplam XP: 0, 100, 300, 600, 1000, 1500, … */
export function xpForLevel(level: number): number {
  return 50 * level * (level - 1);
}

export const LEVEL_TITLES = [
  "Çaylak Okur",
  "Kelime Avcısı",
  "Sayfa Kurdu",
  "Sözlük Kaşifi",
  "Kelime Ustası",
  "Dil Bilgesi",
  "Lügat Efsanesi",
];

export function levelInfo(xp: number) {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level++;
  const start = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return {
    level,
    title: LEVEL_TITLES[Math.min(level - 1, LEVEL_TITLES.length - 1)],
    xpIntoLevel: xp - start,
    xpForNext: next - start,
    progress: (xp - start) / (next - start),
  };
}

export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Seri: bugünden (bugün henüz çalışılmadıysa dünden) geriye doğru kesintisiz aktif gün sayısı.
 * Bugün çalışılmadıysa seri bozulmuş sayılmaz, yalnızca "bugün devam ettir" durumundadır.
 */
export function computeStreak(activeDays: ReadonlySet<string>, now: Date): { streak: number; activeToday: boolean } {
  const activeToday = activeDays.has(dayKey(now));
  const cursor = new Date(now);
  if (!activeToday) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (activeDays.has(dayKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return { streak, activeToday };
}

/** En uzun kesintisiz aktif gün serisi (gün anahtarları "YYYY-MM-DD"). */
export function longestStreak(activeDays: ReadonlySet<string>): number {
  const days = [...activeDays].sort();
  let best = 0;
  let run = 0;
  let prev: Date | null = null;
  for (const key of days) {
    const [y, m, d] = key.split("-").map(Number);
    const cur = new Date(y, m - 1, d);
    if (prev) {
      const next = new Date(prev);
      next.setDate(next.getDate() + 1);
      run = dayKey(next) === key ? run + 1 : 1;
    } else run = 1;
    best = Math.max(best, run);
    prev = cur;
  }
  return best;
}
