import { describe, expect, it } from "vitest";
import { matchesBill } from "../bills";

describe("expense bill file validation", () => {
  it("requires matching file type, size and header", () => {
    const headerBytes = Buffer.from("%PDF-1.7");
    const file = { contentLength: headerBytes.length, contentType: "application/pdf", headerBytes };
    const expected = { sizeBytes: headerBytes.length, contentType: "application/pdf" as const };
    expect(matchesBill(file, expected)).toBe(true);
    expect(matchesBill({ ...file, contentLength: 1 }, expected)).toBe(false);
    expect(matchesBill({ ...file, contentType: "image/png" }, expected)).toBe(false);
    expect(matchesBill({ ...file, headerBytes: Buffer.from("%PDF\xAD1.7", "latin1") }, expected)).toBe(false);
  });

  it("accepts an image only when its signature matches the reported type", () => {
    const headerBytes = Buffer.from([0xff, 0xd8, 0xff]);
    const file = { contentLength: 3, contentType: "image/jpeg", headerBytes };
    expect(matchesBill(file, { sizeBytes: 3, contentType: "image/jpeg" })).toBe(true);
    expect(matchesBill({ ...file, contentType: "image/png" }, { sizeBytes: 3, contentType: "image/png" })).toBe(false);
  });
});
