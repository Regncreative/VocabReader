/**
 * Sözlük / çeviri sağlayıcı arayüzü.
 *
 * Varsayılan sağlayıcı Google Çeviri'nin herkese açık uç noktasıdır (./google.ts). Sonuçlar
 * TranslationCache tablosunda saklanır; aynı kelime için servise tekrar gidilmez ve internet
 * yokken önbellekteki kelimeler çalışmaya devam eder. Önbellekte olmayan kelime çevrimdışıyken
 * seçilirse kullanıcı anlamı elle yazabilir.
 *
 * Başka bir kaynak eklemek için `DictionaryProvider`'ı uygulayıp `getDictionaryProvider()` içinde
 * döndürmek yeterli. `VOCAB_TRANSLATION=off` ortam değişkeni çeviriyi tamamen kapatır.
 */

export type TranslationGroup = { partOfSpeech: string | null; terms: string[] };

export type DictionaryEntry = {
  /** Önerilen Türkçe karşılık */
  meaning: string;
  /** Kelime türüne göre alternatif karşılıklar */
  alternatives: TranslationGroup[];
  partOfSpeech: string | null;
  source: string;
};

export interface DictionaryProvider {
  readonly id: string;
  readonly name: string;
  /** Bulunamazsa null; ağ/servis hatasında hata fırlatır. */
  lookup(word: string, signal?: AbortSignal): Promise<DictionaryEntry | null>;
  /** Dil tespiti (isteğe bağlı): tespit edilen dil kodu ve otomatik çeviri. Ağ hatasında fırlatır. */
  detect?(word: string, signal?: AbortSignal): Promise<{ language: string | null; translation: string } | null>;
  /** İngilizce tanım ve örnek cümleler (isteğe bağlı). Ağ hatasında fırlatır. */
  details?(word: string, signal?: AbortSignal): Promise<{ definition: string | null; examples: string[] } | null>;
  /** Cümle çevirisi (isteğe bağlı, EN → TR). Ağ hatasında fırlatır. */
  translateSentence?(sentence: string, signal?: AbortSignal): Promise<string | null>;
}

let cached: DictionaryProvider | null | undefined;

export async function getDictionaryProvider(): Promise<DictionaryProvider | null> {
  if (cached !== undefined) return cached;
  if (process.env.VOCAB_TRANSLATION === "off") {
    cached = null;
  } else {
    const { googleTranslateProvider } = await import("./google");
    cached = googleTranslateProvider;
  }
  return cached;
}
