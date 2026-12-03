/**
 * Sınırsız test destesi (saf, test edilebilir). Kartlar karıştırılmış turlar hâlinde gelir;
 * bir tur bitince yeni tur yeniden karıştırılır ve aynı kart art arda gelmez.
 */

export function shuffleIds(ids: readonly string[], random: () => number = Math.random): string[] {
  const a = ids.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Yeni tur: karıştırır; ilk kart bir önceki turun son kartıysa yer değiştirir. */
export function nextRound(ids: readonly string[], lastId: string | null, random: () => number = Math.random): string[] {
  const round = shuffleIds(ids, random);
  if (round.length > 1 && round[0] === lastId) [round[0], round[1]] = [round[1], round[0]];
  return round;
}

/**
 * "Bilemedim" denilen kartı kuyrukta biraz ileriye tekrar koyar (hemen değil, birkaç kart sonra).
 * Kuyruk kısa ise sona ekler.
 */
export function requeue(queue: readonly string[], id: string, gap = 3): string[] {
  const rest = queue.filter((x) => x !== id);
  const at = Math.min(gap, rest.length);
  return [...rest.slice(0, at), id, ...rest.slice(at)];
}
