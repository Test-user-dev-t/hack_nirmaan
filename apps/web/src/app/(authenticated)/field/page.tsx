import { redirect } from "next/navigation";
import { homePathFor, type FieldBlocker, type FieldToday, type FieldUpdate } from "@nirman/shared";
import { FieldWorkspace } from "@/components/field/field-workspace";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export default async function FieldPage() {
  const { user } = await requireServerSession();
  if (user.role !== "field") redirect(homePathFor(user.role));

  const [today, updates, blockers] = await Promise.all([
    apiGet<FieldToday>("/api/field/today"),
    apiGet<{ updates: FieldUpdate[] }>("/api/field/submissions?limit=30").then((r) => r.updates),
    apiGet<{ blockers: FieldBlocker[] }>("/api/field/blockers").then((r) => r.blockers),
  ]);

  return <FieldWorkspace initialToday={today} initialUpdates={updates} initialBlockers={blockers} />;
}
