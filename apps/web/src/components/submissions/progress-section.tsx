import Link from "next/link";
import type { SubmissionFormContext, SubmissionListItem, PageInfo, KpiProgress } from "@nirman/shared";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiRequestError } from "@/lib/api-error";
import { apiGet } from "@/lib/api-server";
import { KpiChart } from "@/components/dashboard/kpi-chart";
import { SubmissionHistory } from "./submission-history";
import { SubmissionForm } from "./submission-form";

const HISTORY_PAGE_SIZE = 25;

async function loadForm(base: string, corrects: string | undefined) {
  const query = corrects ? `?corrects=${encodeURIComponent(corrects)}` : "";
  try {
    return { context: await apiGet<SubmissionFormContext>(`${base}/form${query}`), problem: null };
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 400) {
      return { context: null, problem: error.message };
    }
    throw error;
  }
}

export async function ProgressSection({
  projectId,
  canSubmit,
  corrects,
  showDeliveryOverview,
}: {
  projectId: string;
  canSubmit: boolean;
  corrects: string | undefined;
  showDeliveryOverview: boolean;
}) {
  const base = `/api/projects/${encodeURIComponent(projectId)}/submissions`;
  const historyQuery = new URLSearchParams({ limit: String(HISTORY_PAGE_SIZE) });
  const [history, form, delivery] = await Promise.all([
    apiGet<{ submissions: SubmissionListItem[]; page: PageInfo }>(`${base}?${historyQuery.toString()}`),
    canSubmit ? loadForm(base, corrects) : null,
    showDeliveryOverview
      ? apiGet<{ kpis: KpiProgress[] }>(`/api/dashboard/projects/${encodeURIComponent(projectId)}/kpis`)
      : null,
  ]);

  return (
    <div className="space-y-6">
      {showDeliveryOverview ? (
        <Card>
          <CardHeader>
            <CardTitle>Delivery progress</CardTitle>
            <CardDescription>Latest approved values against each KPI&rsquo;s target.</CardDescription>
          </CardHeader>
          <CardContent className="px-0 [&_figcaption]:px-5 [&_figure>div:first-of-type]:px-5">
            {delivery?.kpis.some((kpi) => kpi.percentOfTarget !== null) ? (
              <KpiChart kpis={delivery.kpis} />
            ) : (
              <p className="px-5 text-sm text-ink-3">No KPI progress to show yet.</p>
            )}
          </CardContent>
        </Card>
      ) : null}

      <SubmissionHistory
        projectId={projectId}
        initialSubmissions={history.submissions}
        initialPage={history.page}
        defaultOpen={!showDeliveryOverview}
      />

      {form ? (
        <Card id="submit">
          <CardHeader>
            <CardTitle>{form.context?.correcting ? "Correct a submission" : "Submit progress"}</CardTitle>
            <CardDescription>Send this period&rsquo;s numbers, activity status and photos for review.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {form.context?.correcting ? (
              <div className="rounded-lg border border-brand/30 bg-brand-soft p-3 text-sm text-ink">
                <p>This sends a new submission. The earlier one stays in the history.</p>
                {form.context.correcting.photoCount > 0 ? (
                  <p>Its photos stay with it. Add any photos the correction needs again.</p>
                ) : null}
                <Link href={`/projects/${projectId}?tab=progress`} className="text-brand-ink underline">
                  Cancel correction
                </Link>
              </div>
            ) : null}
            {form.context ? (
              <SubmissionForm key={form.context.correcting?.id ?? "new"} projectId={projectId} context={form.context} />
            ) : (
              <p role="alert" className="text-sm text-bad-ink">
                {form.problem}{" "}
                <Link href={`/projects/${projectId}?tab=progress`} className="text-brand-ink underline">
                  Back to the form
                </Link>
              </p>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
