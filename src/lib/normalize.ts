/**
 * Kelime normalizasyonu — duplicate detection'ın temeli.
 *
 * Bu modül saf (yan etkisiz) ve hem istemcide hem sunucuda çalışır. Sunucu, istemciden gelen
 * değere güvenmez; kayıt sırasında normalizeWord() sunucuda yeniden çalıştırılır ve sonuç
 * veritabanındaki UNIQUE(normalizedWord) kısıtıyla korunur.
 *
 * Kurallar (v1):
 *  - Büyük/küçük harf duyarsız (locale'den bağımsız küçük harf: "I" → "i", Türkçe "ı" değil)
 *  - Baştaki/sondaki noktalama ve semboller temizlenir; kelime içindeki ' ve - korunur
 *    ("don't", "well-known")
 *  - Fazla boşluklar tek boşluğa indirilir
 *  - Kök bulma (stemming) YAPILMAZ: work / working / worked ayrı kayıtlardır
 */

/** Kelimenin başında/sonunda olmaması gereken her şey: harf veya rakam olmayan karakterler. */
const EDGE_NON_WORD = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;

/** Bir kayıt için kabul edilen en fazla kelime sayısı (phrasal verb / kalıp ifade için). */
export const MAX_WORDS_PER_ENTRY = 4;
export const MAX_ENTRY_LENGTH = 64;

/**
 * PDF'ten gelen ham seçimi temizler ama harf büyüklüğünü korur (gösterim formu).
 * Geçerli bir kelime çıkmazsa null döner.
 */
export function cleanSelection(input: string): string | null {
  if (typeof input !== "string") return null;

  let text = input.normalize("NFKC");

  // Yumuşak tire ve sıfır genişlikli karakterler (PDF metin katmanında sık görülür)
  text = text.replace(/[­​-‍⁠﻿]/g, "");
  // Satır sonunda tireyle bölünmüş kelimeyi birleştir: "acknow-\nledge" → "acknowledge"
  text = text.replace(/(\p{L})-\s*[\r\n]+\s*(\p{L})/gu, "$1$2");
  // Tipografik kesme/tırnak işaretlerini ASCII'ye indir: don’t → don't
  text = text.replace(/[‘’‛′ʼ]/g, "'");
  // Tipografik tireleri ASCII tireye indir
  text = text.replace(/[‐‑]/g, "-");
  // Her türlü boşluğu tek boşluğa indir
  text = text.replace(/\s+/gu, " ").trim();
  // Kenar noktalamasını temizle
  text = text.replace(EDGE_NON_WORD, "");

  if (text.length === 0 || text.length > MAX_ENTRY_LENGTH) return null;
  if (!/\p{L}/u.test(text)) return null; // en az bir harf içermeli
  if (text.split(" ").length > MAX_WORDS_PER_ENTRY) return null;

  return text;
}

/**
 * Karşılaştırma ve UNIQUE kısıt için kullanılan anahtar.
 * "Although", "ALTHOUGH", " although, " → "although"
 */
export function normalizeWord(input: string): string | null {
  const cleaned = cleanSelection(input);
  return cleaned === null ? null : cleaned.toLowerCase();
}
