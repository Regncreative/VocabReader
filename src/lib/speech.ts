"use client";

/**
 * Sesli okuma (Text-to-Speech) — tarayıcının yerleşik Web Speech API'si. Ücretsiz, anahtar
 * gerektirmez; Windows/macOS'ta sistem sesleri çevrimdışı da çalışır. Ses yoksa sessizce geçer.
 */

export function canSpeak(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

let cachedVoice: SpeechSynthesisVoice | null | undefined;

function englishVoice(): SpeechSynthesisVoice | null {
  if (cachedVoice !== undefined && cachedVoice !== null) return cachedVoice;
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return null;
  cachedVoice =
    voices.find((v) => v.lang === "en-US" && /natural|online|neural/i.test(v.name)) ??
    voices.find((v) => v.lang === "en-US") ??
    voices.find((v) => v.lang.startsWith("en")) ??
    null;
  return cachedVoice;
}

export function speak(text: string, options: { rate?: number; lang?: string } = {}) {
  if (!canSpeak() || !text.trim()) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = options.lang ?? "en-US";
  u.rate = options.rate ?? 0.95;
  const voice = u.lang.startsWith("en") ? englishVoice() : null;
  if (voice) u.voice = voice;
  synth.speak(u);
}
