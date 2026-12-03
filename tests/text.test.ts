import { describe, expect, it } from "vitest";
import { extractSentence } from "@/lib/text";

function sentenceOf(text: string, word: string, occurrence = 0) {
  let idx = -1;
  for (let i = 0; i <= occurrence; i++) idx = text.indexOf(word, idx + 1);
  if (idx < 0) throw new Error(`"${word}" bulunamadı`);
  return extractSentence(text, idx, idx + word.length);
}

describe("extractSentence", () => {
  const text = "He left early. Although it was raining, she walked home! Did she get wet? Yes.";

  it("seçili kelimenin bulunduğu cümleyi döndürür", () => {
    expect(sentenceOf(text, "Although")).toBe("Although it was raining, she walked home!");
    expect(sentenceOf(text, "wet")).toBe("Did she get wet?");
    expect(sentenceOf(text, "early")).toBe("He left early.");
    expect(sentenceOf(text, "Yes")).toBe("Yes.");
  });

  it("satır sonlarını ve fazla boşlukları sadeleştirir", () => {
    const t = "First one.  The quick\nbrown   fox\njumps over the dog.  Last.";
    expect(sentenceOf(t, "fox")).toBe("The quick brown fox jumps over the dog.");
  });

  it("kısaltmaları, baş harfleri ve ondalık sayıları cümle sonu saymaz", () => {
    expect(sentenceOf("Intro. Dr. Smith met Mr. Jones today. End.", "Jones")).toBe(
      "Dr. Smith met Mr. Jones today.",
    );
    expect(sentenceOf("Intro. J. R. R. Tolkien wrote it. End.", "wrote")).toBe(
      "J. R. R. Tolkien wrote it.",
    );
    expect(sentenceOf("Intro. Pi is 3.14 roughly. End.", "roughly")).toBe("Pi is 3.14 roughly.");
    expect(sentenceOf("Intro. Use tools, e.g. hammers, daily. End.", "daily")).toBe(
      "Use tools, e.g. hammers, daily.",
    );
  });

  it("kapanış tırnaklarını cümleye dahil eder", () => {
    const t = 'She said, "Stop here." Then she left.';
    expect(sentenceOf(t, "Stop")).toBe('She said, "Stop here."');
    expect(sentenceOf(t, "left")).toBe("Then she left.");
  });

  it("noktalama yoksa tüm metni döndürür", () => {
    expect(sentenceOf("no punctuation at all here", "punctuation")).toBe("no punctuation at all here");
  });

  it("çok uzun cümleyi seçimin çevresinden keser", () => {
    const words = Array.from({ length: 120 }, (_, i) => `word${i}`);
    words[60] = "TARGET";
    const t = words.join(" ") + ".";
    const s = sentenceOf(t, "TARGET")!;
    expect(s.length).toBeLessThanOrEqual(310);
    expect(s).toContain("TARGET");
    expect(s.startsWith("…")).toBe(true);
    expect(s.endsWith("…")).toBe(true);
  });

  it("geçersiz aralıklar için null döner", () => {
    expect(extractSentence("", 0, 1)).toBeNull();
    expect(extractSentence("abc", 2, 2)).toBeNull();
    expect(extractSentence("abc", 0, 10)).toBeNull();
  });
});
