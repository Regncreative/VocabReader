import type { PrismaClient } from "@/generated/prisma/client";
import { dayKey, GAMES, longestStreak, type GameId } from "@/lib/gamification";
import { startOfDay } from "@/lib/learning";

const DAY_MS = 86_400_000;
export const HEATMAP_WEEKS = 12;

export type HeatDay = { key: string; date: Date; count: number };

/**
 * İstatistik sayfası verisi: son 12 haftanın günlük aktivitesi (tekrar + oyun cevabı + yeni kelime),
 * doğruluk oranları, seriler, haftalık eklenen kelime, oyun rekorları, en zor ve en sık görülen kelimeler.
 */
export async function getStatistics(db: PrismaClient, now = new Date()) {
  const today = startOfDay(now);
  // Isı haritası pazartesiden başlayan tam haftalar gösterir
  const weekday = (today.getDay() + 6) % 7;
  const from = new Date(today.getTime() - ((HEATMAP_WEEKS - 1) * 7 + weekday) * DAY_MS);

  const [reviews, practice, added, reviewAgg, reviewCorrect, practiceAgg, practiceCorrect, scores, hardest, mostSeen, allPracticeDays, allReviewDays] =
    await Promise.all([
      db.reviewLog.findMany({ where: { reviewedAt: { gte: from } }, select: { reviewedAt: true } }),
      db.practiceLog.findMany({ where: { createdAt: { gte: from } }, select: { createdAt: true } }),
      db.vocabulary.findMany({ where: { createdAt: { gte: from }, origin: { not: "oxford3000" } }, select: { createdAt: true } }),
      db.reviewLog.count(),
      db.reviewLog.count({ where: { correct: true } }),
      db.practiceLog.count(),
      db.practiceLog.count({ where: { correct: true } }),
      db.gameScore.groupBy({ by: ["game"], _max: { score: true }, _count: { _all: true } }),
      db.vocabulary.findMany({
        where: { forgottenCount: { gt: 0 } },
        orderBy: [{ forgottenCount: "desc" }, { word: "asc" }],
        take: 6,
        select: { id: true, word: true, meaning: true, forgottenCount: true, cefr: true },
      }),
      db.vocabulary.findMany({
        where: { seenCount: { gt: 0 } },
        orderBy: [{ seenCount: "desc" }, { word: "asc" }],
        take: 6,
        select: { id: true, word: true, meaning: true, cefr: true, seenCount: true },
      }),
      db.practiceLog.findMany({ select: { createdAt: true } }),
      db.reviewLog.findMany({ select: { reviewedAt: true } }),
    ]);

  const counts = new Map<string, number>();
  const bump = (d: Date) => counts.set(dayKey(d), (counts.get(dayKey(d)) ?? 0) + 1);
  reviews.forEach((r) => bump(r.reviewedAt));
  practice.forEach((p) => bump(p.createdAt));
  added.forEach((v) => bump(v.createdAt));

  const heatmap: HeatDay[] = [];
  for (let t = from.getTime(); t <= today.getTime(); t += DAY_MS) {
    const date = new Date(t);
    // Yaz saati geçişlerinde gün kaymasın diye yerel gün başına hizala
    const local = startOfDay(new Date(date.getTime() + 2 * 3600 * 1000));
    const key = dayKey(local);
    if (heatmap.length && heatmap[heatmap.length - 1].key === key) continue;
    heatmap.push({ key, date: local, count: counts.get(key) ?? 0 });
  }

  // Son 8 haftada eklenen kelime (haftalık)
  // Son hafta yarın 00:00'da biter (hariç); her hafta 7 gün geriye gider
  const lastEnd = today.getTime() + DAY_MS;
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const end = new Date(lastEnd - (7 - i) * 7 * DAY_MS);
    return { start: new Date(end.getTime() - 7 * DAY_MS), end, added: 0 };
  });
  const addedAll = await db.vocabulary.findMany({
    where: { createdAt: { gte: weeks[0].start }, origin: { not: "oxford3000" } },
    select: { createdAt: true },
  });
  for (const v of addedAll) {
    const w = weeks.find((x) => v.createdAt >= x.start && v.createdAt < x.end);
    if (w) w.added += 1;
  }

  const activeDays = new Set<string>([
    ...allPracticeDays.map((p) => dayKey(p.createdAt)),
    ...allReviewDays.map((r) => dayKey(r.reviewedAt)),
  ]);

  const games = Object.fromEntries(
    GAMES.map((g) => {
      const row = scores.find((s) => s.game === g);
      return [g, { best: row?._max.score ?? null, plays: row?._count._all ?? 0 }];
    }),
  ) as Record<GameId, { best: number | null; plays: number }>;

  return {
    heatmap,
    activeDayCount: heatmap.filter((d) => d.count > 0).length,
    reviews: { total: reviewAgg, correct: reviewCorrect },
    practice: { total: practiceAgg, correct: practiceCorrect },
    bestStreak: longestStreak(activeDays),
    weeks,
    games,
    hardest,
    mostSeen,
  };
}
