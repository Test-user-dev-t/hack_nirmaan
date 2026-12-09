// Temporary copies of the L0 API contracts, kept inside the L7 edit scope.
import type { Role } from "@nirman/shared";

export const REQUEST_STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export type Decision = Exclude<RequestStatus, "PENDING">;

interface RequestDecision {
  by: { id: string; name: string };
  note: string;
  at: string;
}

export interface AccountRequestDto {
  id: string;
  projectId: string;
  projectName: string;
  siteId: string;
  siteName: string;
  fullName: string;
  email: string;
  phone: string | null;
  reason: string;
  requestedBy: { id: string; name: string };
  status: RequestStatus;
  decision: RequestDecision | null;
  createdUserId: string | null;
  createdAt: string;
}

export interface ChangeRequestDto {
  id: string;
  projectId: string;
  projectName: string;
  kind: "EXTRA_FUNDS" | "TIMELINE_EXTENSION" | "RESOURCE" | "OTHER";
  amount: string | null;
  neededBy: string | null;
  reason: string;
  raisedBy: { id: string; name: string; role: Role };
  status: RequestStatus;
  decision: RequestDecision | null;
  createdAt: string;
}

export const REQUEST_LABELS = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
} satisfies Record<RequestStatus, string>;

export const CHANGE_REQUEST_LABELS = {
  EXTRA_FUNDS: "Extra funds",
  TIMELINE_EXTENSION: "Timeline extension",
  RESOURCE: "Resources",
  OTHER: "Other request",
} satisfies Record<ChangeRequestDto["kind"], string>;
