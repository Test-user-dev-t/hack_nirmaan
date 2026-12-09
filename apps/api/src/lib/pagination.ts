import { decodeCursor, encodeCursor, pageQuerySchema, type PageInfo } from "@nirman/shared";
import { ProjectInputError } from "@/modules/projects/errors";

export interface PageRequest {
  limit: number;
  offset: number;
  q: string | undefined;
}

/** Read `limit`, `cursor` and `q` from a query string. A cursor we did not issue is refused. */
export function parsePage(query: unknown): PageRequest {
  const parsed = pageQuerySchema.parse(query ?? {});
  const offset = decodeCursor(parsed.cursor);
  if (offset === null) throw new ProjectInputError("That page cursor is not valid. Start again from the first page.", "cursor");
  return { limit: parsed.limit, offset, q: parsed.q || undefined };
}

/** The `page` block that goes next to a list in a response. */
export function pageInfo(request: PageRequest, total: number, returned: number): PageInfo {
  const next = request.offset + returned;
  return { total, limit: request.limit, nextCursor: returned > 0 && next < total ? encodeCursor(next) : null };
}

/** Page a list that is already in memory (for lists that are worked out from many rows). */
export function pageOf<T>(items: readonly T[], request: PageRequest): { items: T[]; page: PageInfo } {
  const slice = items.slice(request.offset, request.offset + request.limit);
  return { items: slice, page: pageInfo(request, items.length, slice.length) };
}

/** Search text as plain text: `%`, `_` and `\` would otherwise act as wildcards in a LIKE match. */
export function plainSearch(text: string): string {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}
