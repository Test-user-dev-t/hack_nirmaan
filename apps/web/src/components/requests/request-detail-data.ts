import type { ChangeRequestWorkflowDto, PageInfo } from "@nirman/shared";
import { changeRequestApi } from "@/components/workflow/endpoints";
import { loadWorkflow, type WorkflowResult } from "@/components/workflow/load";
import { apiGet } from "@/lib/api-server";

export async function loadChangeRequest(id: string, projectId?: string): Promise<WorkflowResult<ChangeRequestWorkflowDto>> {
  const detail = await loadWorkflow(apiGet<{ request: ChangeRequestWorkflowDto }>(changeRequestApi(id)));
  if (detail.state === "ready") return { state: "ready", data: detail.data.request };
  if (detail.state !== "empty" || !projectId) return detail;

  // R2 currently exposes full request history on its project-filtered list.
  const query = new URLSearchParams({ projectId, limit: "100" });
  const seen = new Set<string>();
  for (;;) {
    const list = await loadWorkflow(apiGet<{ items: ChangeRequestWorkflowDto[]; page?: PageInfo }>(`/api/requests?${query}`));
    if (list.state !== "ready") return list;
    const request = list.data.items.find((item) => item.id === id);
    if (request) return { state: "ready", data: request };
    const next = list.data.page?.nextCursor;
    if (!next || seen.has(next)) return { state: "empty" };
    seen.add(next);
    query.set("cursor", next);
  }
}
