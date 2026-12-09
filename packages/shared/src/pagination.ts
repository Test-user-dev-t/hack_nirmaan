import { z } from "zod";

/*
 * Lists come back a page at a time. Every paged list takes `limit` (1-100, default 50), an opaque
 * `cursor` from the previous page, and where it makes sense a search text `q`. Each response keeps
 * its usual list and adds `page`, so a client that ignores it still works on the first page.
 */

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 100;

export const pageQuerySchema = z.object({
  limit: z.coerce.number().int().min(1, "Use a page size of at least 1.").max(MAX_PAGE_SIZE, `Use a page size of at most ${MAX_PAGE_SIZE}.`).default(DEFAULT_PAGE_SIZE),
  cursor: z.string().trim().max(100).optional(),
  q: z.string().trim().max(100).optional(),
});

export type PageQuery = z.infer<typeof pageQuerySchema>;

export interface PageInfo {
  /** How many rows match in all, across every page. */
  total: number;
  limit: number;
  /** Pass as `cursor` for the next page; null on the last page. */
  nextCursor: string | null;
}

/** Cursors are opaque to clients: the position of the next row, wrapped so it can change later. */
export function encodeCursor(offset: number): string {
  return btoa(`o:${offset}`).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The offset a cursor stands for, or null when it was not made by encodeCursor. */
export function decodeCursor(cursor: string | undefined): number | null {
  if (!cursor) return 0;
  let text: string;
  try {
    text = atob(cursor.replace(/-/g, "+").replace(/_/g, "/"));
  } catch {
    return null;
  }
  const match = /^o:(\d{1,9})$/.exec(text);
  return match ? Number(match[1]) : null;
}
