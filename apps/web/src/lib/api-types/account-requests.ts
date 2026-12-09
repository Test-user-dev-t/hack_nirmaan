export type AccountRequestStatus = "PENDING" | "APPROVED" | "REJECTED";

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
  status: AccountRequestStatus;
  decision: { by: { id: string; name: string }; note: string; at: string } | null;
  createdUserId: string | null;
  createdAt: string;
}
