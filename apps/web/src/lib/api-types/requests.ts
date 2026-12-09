import type { Role } from "@nirman/shared";

export const REQUEST_KINDS = ["EXTRA_FUNDS", "TIMELINE_EXTENSION", "RESOURCE", "OTHER"] as const;
export const REQUEST_STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;

export type RequestKind = (typeof REQUEST_KINDS)[number];
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export interface ChangeRequestDto {
  id: string;
  projectId: string;
  projectName: string;
  kind: RequestKind;
  amount: string | null;
  neededBy: string | null;
  reason: string;
  raisedBy: { id: string; name: string; role: Role };
  status: RequestStatus;
  decision: { by: { id: string; name: string }; note: string; at: string } | null;
  createdAt: string;
}

export interface CreateChangeRequestInput {
  projectId: string;
  kind: RequestKind;
  amount?: string;
  neededBy?: string;
  reason: string;
}
