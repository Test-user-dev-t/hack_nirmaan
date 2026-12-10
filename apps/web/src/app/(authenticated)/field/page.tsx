import { redirect } from "next/navigation";
import { homePathFor } from "@nirman/shared";
import type { SiteBlocker } from "@/components/field/field-blockers";
import { FieldWorkspace, type HistoryPage, type SiteToday } from "@/components/field/field-workspace";
import { Alert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import { ApiRequestError } from "@/lib/api-error";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

async function loadFieldPage() {
  try {
    const [today, history, result] = await Promise.all([
      apiGet<SiteToday>("/api/field/today"),
      apiGet<HistoryPage>("/api/field/submissions?limit=30"),
      apiGet<{ blockers: SiteBlocker[] }>("/api/field/blockers"),
    ]);

    return { today, history, blockers: result.blockers };
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 401) redirect("/login");
    if (error instanceof ApiRequestError && error.status === 403) {
      return null;
    }
    throw error;
  }
}

export default async function FieldPage() {
  const { user } = await requireServerSession();
  if (user.role !== "field") redirect(homePathFor(user.role));
  const data = await loadFieldPage();

  if (!data) return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageHeader title="Field workspace" />
      <Alert variant="warning" title="You don’t have access to a site">
        Ask your operations manager to check your site assignment.
      </Alert>
    </div>
  );
  return <FieldWorkspace key={`${user.id}:${data.today.site.id}`} ownerId={user.id} {...data} />;
}
