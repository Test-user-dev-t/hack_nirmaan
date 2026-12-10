import type { FieldBlocker, FieldToday, FieldUpdate } from "@nirman/shared";
import { FieldWorkspace } from "@/components/field/field-workspace";
import { handleAccessError } from "@/lib/access";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export const metadata = { title: "Field workspace" };

async function loadFieldData() {
  try {
    return await Promise.all([
      apiGet<FieldToday>("/api/field/today"),
      apiGet<{ updates: FieldUpdate[] }>("/api/field/submissions?limit=25"),
      apiGet<{ blockers: FieldBlocker[] }>("/api/field/blockers"),
    ]);
  } catch (error) {
    handleAccessError(error);
  }
}

export default async function FieldPage() {
  await requireServerSession();
  const [today, subs, blockers] = await loadFieldData();
  return (
    <FieldWorkspace
      initialToday={today}
      initialUpdates={subs.updates}
      initialBlockers={blockers.blockers}
    />
  );
}
