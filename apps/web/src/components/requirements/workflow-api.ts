import { opportunityParamsSchema, pageQuerySchema, type FeasibilityRoundDto, type OpportunityDto, type PageInfo } from "@nirman/shared";
import { redirect } from "next/navigation";
import { ApiRequestError } from "@/lib/api-error";
import { apiGet } from "@/lib/api-server";

export async function readWorkflow<T>(path: string): Promise<T | null> {
  try {
    return await apiGet<T>(path);
  } catch (error) {
    if (error instanceof ApiRequestError) {
      if (error.status === 404) return null;
      if (error.status === 403) redirect("/forbidden");
      if (error.status === 401) redirect("/login");
    }
    throw error;
  }
}

export async function readWorkflowList<T, K extends string>(path: string, key: K): Promise<T[] | null> {
  const rows: T[] = [];
  let cursor: string | undefined;
  const seen = new Set<string>();
  do {
    const query = pageQuerySchema.parse({ cursor });
    const url = query.cursor
      ? `${path}${path.includes("?") ? "&" : "?"}${new URLSearchParams({ cursor: query.cursor })}`
      : path;
    const result: (Record<K, T[]> & { page?: PageInfo }) | null = await readWorkflow(url);
    if (!result) return null;
    if (!Array.isArray(result[key])) throw new Error("The API returned an invalid list.");
    rows.push(...result[key]);
    cursor = result.page?.nextCursor ?? undefined;
    if (cursor && seen.has(cursor)) throw new Error("The API returned a repeated page.");
    if (cursor) seen.add(cursor);
  } while (cursor);
  return rows;
}

export interface OpportunityDetail {
  opportunity: OpportunityDto;
  feasibilityRounds: FeasibilityRoundDto[];
  proposalId: string | null;
}

export function opportunityApiPath(id: string) {
  return `/api/opportunities/${encodeURIComponent(opportunityParamsSchema.parse({ id }).id)}`;
}
