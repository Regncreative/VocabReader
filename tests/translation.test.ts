import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import type { DictionaryProvider } from "@/server/dictionary";
import { parseGoogleResponse } from "@/server/dictionary/google";
import { getTranslation } from "@/server/services/translation-service";
import { resetTables, setupTestDb, type TestDb } from "./helpers/test-db";

describe("parseGoogleResponse", () => {
  it("ana çeviriyi ve kelime türüne göre karşılıkları ayrıştırır", () => {
    const json = [
      [["rağmen", "although", null, null, 10]],
      [
        ["conjunction", ["rağmen", "karşın", "gerçi"], []],
        ["adverb", ["yine de"], []],
      ],
      "en",
    ];
    expect(parseGoogleResponse(json)).toEqual({
      meaning: "rağmen",
      alternatives: [
        { partOfSpeech: "conjunction", terms: ["rağmen", "karşın", "gerçi"] },
        { partOfSpeech: "adverb", terms: ["yine de"] },
      ],
      partOfSpeech: "conjunction",
      source: "google",
    });
  });

  it("parçalı cümle çevirisini birleştirir, sözlük kısmı yoksa boş bırakır", () => {
    const json = [[["kendini ", "look", null], ["toparla", "up", null]], null, "en"];
    expect(parseGoogleResponse(json)).toMatchObject({ meaning: "kendini toparla", alternatives: [], partOfSpeech: null });
  });

  it("tanımadığı kelime türünü partOfSpeech'e yazmaz", () => {
    const json = [[["x", "x"]], [["abbreviation", ["kısaltma"]]]];
    expect(parseGoogleResponse(json)?.partOfSpeech).toBeNull();
  });

  it("geçersiz yanıtlar için null döner", () => {
    expect(parseGoogleResponse(null)).toBeNull();
    expect(parseGoogleResponse({})).toBeNull();
    expect(parseGoogleResponse([[], []])).toBeNull();
  });
});

describe("getTranslation", () => {
  let t: TestDb;
  let db: PrismaClient;

  beforeAll(async () => {
    t = await setupTestDb();
    db = t.db;
  }, 120_000);
  afterAll(() => t?.cleanup());
  beforeEach(async () => {
    await resetTables(db);
    await db.translationCache.deleteMany();
  });

  const fake = (impl: DictionaryProvider["lookup"]): DictionaryProvider => ({ id: "fake", name: "Fake", lookup: vi.fn(impl) });

  it("ilk seferde sağlayıcıya gider, sonra önbellekten döner", async () => {
    const provider = fake(async () => ({
      meaning: "rağmen",
      alternatives: [{ partOfSpeech: "conjunction", terms: ["rağmen", "karşın"] }],
      partOfSpeech: "conjunction",
      source: "fake",
    }));
    const first = await getTranslation(db, "Although,", { provider });
    expect(first).toMatchObject({ status: "ok", meaning: "rağmen", cached: false });
    const second = await getTranslation(db, "ALTHOUGH", { provider });
    expect(second).toMatchObject({
      status: "ok",
      meaning: "rağmen",
      cached: true,
      alternatives: [{ partOfSpeech: "conjunction", terms: ["rağmen", "karşın"] }],
    });
    expect(provider.lookup).toHaveBeenCalledTimes(1);
    expect(provider.lookup).toHaveBeenCalledWith("although");
  });

  it("servis hatasında 'unavailable' döner ve önbelleğe yazmaz", async () => {
    const provider = fake(async () => {
      throw new Error("offline");
    });
    expect(await getTranslation(db, "although", { provider })).toMatchObject({ status: "unavailable" });
    expect(await db.translationCache.count()).toBe(0);
  });

  it("bulunamayan kelime için 'not_found' döner", async () => {
    expect(await getTranslation(db, "qwzx", { provider: fake(async () => null) })).toEqual({ status: "not_found" });
  });

  it("çeviri kapalıysa ama önbellekte varsa yine de önbellekten döner", async () => {
    await db.translationCache.create({
      data: { normalizedWord: "although", translation: "rağmen", alternatives: "[]", source: "google" },
    });
    expect(await getTranslation(db, "although", { provider: null })).toMatchObject({ status: "ok", cached: true });
    expect(await getTranslation(db, "unknown", { provider: null })).toMatchObject({ status: "unavailable" });
  });
});
