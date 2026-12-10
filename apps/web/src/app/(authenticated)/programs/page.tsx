import type { ProgramTemplateSummary } from "@nirman/shared";
import { ProgramsWorkspace } from "@/components/programs/programs-workspace";
import { handleAccessError } from "@/lib/access";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export const metadata = { title: "Programmes" };

async function loadPrograms() {
  try {
    return await apiGet<{ templates: ProgramTemplateSummary[] }>("/api/programs?includeArchived=true");
  } catch (error) {
    handleAccessError(error);
  }
}

export default async function ProgramsPage() {
  await requireServerSession();
  const res = await loadPrograms();
  return <ProgramsWorkspace initialPrograms={res.templates} />;
}
