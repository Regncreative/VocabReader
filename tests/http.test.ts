import { describe, expect, it } from "vitest";
import { isSameOriginRequest, parseRange } from "@/server/http";

describe("parseRange", () => {
  it("başlık yoksa null döner", () => {
    expect(parseRange(null, 100)).toBeNull();
  });

  it("geçerli aralıkları çözer", () => {
    expect(parseRange("bytes=0-9", 100)).toEqual({ start: 0, end: 9 });
    expect(parseRange("bytes=90-", 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange("bytes=-10", 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange("bytes=50-500", 100)).toEqual({ start: 50, end: 99 });
  });

  it("geçersiz aralıkları reddeder", () => {
    expect(parseRange("bytes=100-", 100)).toBe("invalid");
    expect(parseRange("bytes=9-0", 100)).toBe("invalid");
    expect(parseRange("bytes=-", 100)).toBe("invalid");
    expect(parseRange("bytes=0-1,5-6", 100)).toBe("invalid");
    expect(parseRange("items=0-1", 100)).toBe("invalid");
  });
});

describe("isSameOriginRequest", () => {
  const req = (headers: Record<string, string>) =>
    new Request("http://localhost:3000/api/x", { method: "POST", headers });

  it("aynı origin'den gelen isteği kabul eder", () => {
    expect(isSameOriginRequest(req({ origin: "http://localhost:3000", host: "localhost:3000" }))).toBe(true);
    expect(isSameOriginRequest(req({ "sec-fetch-site": "same-origin", host: "localhost:3000" }))).toBe(true);
  });

  it("başka siteden gelen isteği reddeder", () => {
    expect(isSameOriginRequest(req({ origin: "https://evil.example", host: "localhost:3000" }))).toBe(false);
    expect(
      isSameOriginRequest(req({ "sec-fetch-site": "cross-site", origin: "http://localhost:3000", host: "localhost:3000" })),
    ).toBe(false);
    expect(isSameOriginRequest(req({ host: "localhost:3000" }))).toBe(false);
  });
});
