import type { InteractionDto, PageInfo, ReportListItem, ReportWorkflowDto } from "@nirman/shared";

export function projectApi(projectId: string) {
  return `/api/projects/${encodeURIComponent(projectId)}`;
}

export function conversationHref(projectId: string, interactionId?: string) {
  const path = `/projects/${encodeURIComponent(projectId)}?tab=conversation`;
  return interactionId ? `${path}#interaction-${encodeURIComponent(interactionId)}` : path;
}

export function interactionApi(interactionId: string) {
  return `/api/interactions/${encodeURIComponent(interactionId)}`;
}

export function changeRequestApi(id: string) {
  return `/api/requests/${encodeURIComponent(id)}`;
}

export function changeRequestHref(id: string, projectId: string) {
  return `/requests/${encodeURIComponent(id)}?${new URLSearchParams({ projectId })}`;
}

export function reportApi(id: string) {
  return `/api/reports/${encodeURIComponent(id)}`;
}

export interface InteractionList {
  items: InteractionDto[];
  page?: PageInfo;
}

export type WorkflowReportListItem = ReportListItem & Partial<Pick<ReportWorkflowDto, "status" | "sentToDonorAt">>;
