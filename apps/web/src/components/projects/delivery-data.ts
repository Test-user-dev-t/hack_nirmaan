import type { ActivityRow, PageInfo, SiteRow } from "@nirman/shared";

export async function loadDelivery(projectId: string, get: <T>(path: string) => Promise<T>) {
  const base = `/api/projects/${encodeURIComponent(projectId)}`;

  async function loadSites() {
    const sites: SiteRow[] = [];
    let cursor: string | null = null;
    do {
      const query = new URLSearchParams({ limit: "100" });
      if (cursor) query.set("cursor", cursor);
      const result: { sites: SiteRow[]; page: PageInfo } = await get(`${base}/sites?${query}`);
      sites.push(...result.sites);
      cursor = result.page.nextCursor;
    } while (cursor);
    return sites;
  }

  const [sites, { activities }] = await Promise.all([
    loadSites(),
    get<{ activities: ActivityRow[] }>(`${base}/activities`),
  ]);
  return { sites, activities };
}
