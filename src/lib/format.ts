const dateFormatter = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", year: "numeric" });

export function formatDate(date: Date): string {
  return dateFormatter.format(date);
}

export const STATUS_LABELS = {
  NEW: "Yeni",
  LEARNING: "Öğreniliyor",
  LEARNED: "Öğrenildi",
} as const;

export type VocabularyStatusKey = keyof typeof STATUS_LABELS;

/** "az önce", "5 dk önce", "3 saat önce", "dün", "4 gün önce", sonra tarih. Yalnızca sunucuda kullanılır. */
export function formatRelative(date: Date, now: Date = new Date()): string {
  const sec = Math.max(0, Math.round((now.getTime() - date.getTime()) / 1000));
  if (sec < 60) return "az önce";
  const min = Math.round(sec / 60);
  if (min < 60) return `${min} dk önce`;
  const hours = Math.round(min / 60);
  if (hours < 24) return `${hours} saat önce`;
  const days = Math.round(hours / 24);
  if (days === 1) return "dün";
  if (days < 7) return `${days} gün önce`;
  return formatDate(date);
}
