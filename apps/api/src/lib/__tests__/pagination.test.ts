import { describe, expect, it } from "vitest";
import { decodeCursor, encodeCursor, MAX_PAGE_SIZE } from "@nirman/shared";
import { pageInfo, pageOf, parsePage } from "../pagination";

describe("paging helpers", () => {
  it("round-trips a position and refuses a cursor we did not issue", () => {
    expect(decodeCursor(undefined)).toBe(0);
    expect(decodeCursor(encodeCursor(150))).toBe(150);
    for (const bad of ["abc", "!!!", btoa("o:-1"), btoa("o:1x"), btoa("x:5"), btoa("o:" + "9".repeat(12))]) {
      expect(decodeCursor(bad)).toBeNull();
    }
  });

  it("defaults to 50 and keeps the page size between 1 and 100", () => {
    expect(parsePage({})).toEqual({ limit: 50, offset: 0, q: undefined });
    expect(parsePage({ limit: "100" }).limit).toBe(MAX_PAGE_SIZE);
    for (const limit of ["0", "-1", "101", "abc", "1.5"]) expect(() => parsePage({ limit })).toThrow();
    expect(() => parsePage({ cursor: "nonsense" })).toThrow(/cursor/i);
    expect(parsePage({ q: "  school  " }).q).toBe("school");
    expect(parsePage({ q: "   " }).q).toBeUndefined();
    expect(() => parsePage({ q: "x".repeat(101) })).toThrow();
  });

  it("reports the next cursor until the last page", () => {
    const rows = Array.from({ length: 5 }, (_, i) => i);
    const first = pageOf(rows, parsePage({ limit: "2" }));
    expect(first.items).toEqual([0, 1]);
    expect(first.page).toMatchObject({ total: 5, limit: 2 });
    const second = pageOf(rows, parsePage({ limit: "2", cursor: first.page.nextCursor! }));
    expect(second.items).toEqual([2, 3]);
    const last = pageOf(rows, parsePage({ limit: "2", cursor: second.page.nextCursor! }));
    expect(last.items).toEqual([4]);
    expect(last.page.nextCursor).toBeNull();
    // Past the end: empty, no cursor, no error.
    expect(pageOf(rows, parsePage({ cursor: encodeCursor(99) }))).toMatchObject({ items: [], page: { total: 5, nextCursor: null } });
    expect(pageInfo({ limit: 5, offset: 0, q: undefined }, 5, 5).nextCursor).toBeNull();
  });
});

describe("plain search text", () => {
  it("escapes the characters that act as wildcards", async () => {
    const { plainSearch } = await import("../pagination");
    expect(plainSearch("50%_off\\")).toBe("50\\%\\_off\\\\");
    expect(plainSearch("school")).toBe("school");
  });
});
