import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { inspectPdf, PdfInspectError } from "@/server/pdf/inspect";
import { makePdf } from "./helpers/make-pdf";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vocab-inspect-"));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

function write(name: string, data: Buffer | string) {
  const p = path.join(dir, name);
  fs.writeFileSync(p, data);
  return p;
}

describe("inspectPdf", () => {
  it("geçerli PDF'in sayfa sayısını döndürür", async () => {
    const p = write("ok.pdf", makePdf([["Page one"], ["Page two"], ["Page three"]]));
    await expect(inspectPdf(p)).resolves.toEqual({ totalPages: 3 });
  });

  it("PDF olmayan dosyayı reddeder", async () => {
    const p = write("fake.pdf", "hello world");
    await expect(inspectPdf(p)).rejects.toMatchObject({ code: "NOT_PDF" });
  });

  it("bozuk PDF'i reddeder", async () => {
    const p = write("broken.pdf", "%PDF-1.4\nthis is not really a pdf");
    const err = await inspectPdf(p).catch((e) => e);
    expect(err).toBeInstanceOf(PdfInspectError);
  });
});
