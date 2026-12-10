import type { AuditLogResponse } from "@nirman/shared";
import { AuditWorkspace } from "@/components/audit/audit-workspace";
import { handleAccessError } from "@/lib/access";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export const metadata = { title: "Activity log" };

async function loadAudit(): Promise<AuditLogResponse> {
  try {
    return await apiGet<AuditLogResponse>("/api/audit?limit=50");
  } catch (error) {
    handleAccessError(error);
  }
}

export default async function AuditPage() {
  await requireServerSession();
  const data = await loadAudit();
  return <AuditWorkspace initialData={data} />;
}
