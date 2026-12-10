import { redirect } from "next/navigation";
import type { ProgramTemplateSummary } from "@nirman/shared";
import { ProgramsWorkspace } from "@/components/programs/programs-workspace";
import { handleAccessError } from "@/lib/access";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";
import { canManageInUi } from "@/lib/ui-permissions";

export const metadata = { title: "Programmes" };

async function loadPrograms() {
  try {
    return await apiGet<{ templates: ProgramTemplateSummary[] }>("/api/programs?includeArchived=true");
  } catch (error) {
    handleAccessError(error);
  }
}

export default async function ProgramsPage() {
  const { user } = await requireServerSession();
  if (!canManageInUi(user)) redirect("/forbidden");
  const res = await loadPrograms();
  return <ProgramsWorkspace initialPrograms={res.templates} canManage />;
}
