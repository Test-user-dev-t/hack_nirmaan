import Link from "next/link";
import { ACTIVITY_STATE_LABELS, formatDate, type CheckQueueItem, type SubmissionDetail } from "@nirman/shared";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { apiGet } from "@/lib/api-server";
import { FirstCheckForm } from "./first-check-form";
import { LoadProblem } from "./load-problem";
import { loadOperationsData } from "./server-data";

export async function FirstCheckView({ projectId, submissionId }: { projectId: string; submissionId: string }) {
  const queue = await loadOperationsData(apiGet<{ queue: CheckQueueItem[] }>("/api/checks/queue"), "Could not load the first-check queue.");
  const entry = queue.data?.queue.find((item) => item.submissionId === submissionId && item.projectId === projectId);
  const crumbs = [{ label: "Progress", href: "/progress#first-check" }, { label: "First check" }];
  if (!entry) {
    return (
      <>
        <PageHeader title="First check" crumbs={crumbs} />
        <LoadProblem problem={queue.problem ?? "This update is no longer in your first-check queue."} href="/progress#first-check" />
      </>
    );
  }

  const detailHref = `/projects/${encodeURIComponent(projectId)}/submissions/${encodeURIComponent(submissionId)}`;
  const { data } = await loadOperationsData(apiGet<{ submission: SubmissionDetail }>(`/api${detailHref}`), "Could not load the field update.");
  const update = data?.submission;
  return (
    <>
      <PageHeader
        title="Check field update"
        crumbs={crumbs}
        description={`${entry.projectName}${entry.siteName ? ` · ${entry.siteName}` : ""} · ${entry.submittedByName}`}
        actions={update ? <Link href={detailHref} className={buttonVariants({ variant: "outline" })}>View full update</Link> : null}
      />
      {update ? (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <Card className="min-w-0 shadow-none">
            <CardHeader>
              <CardTitle>Submitted progress</CardTitle>
              <CardDescription>{formatDate(update.periodStart)} to {formatDate(update.periodEnd)}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5 text-sm">
              <section className="space-y-2">
                <h3 className="font-semibold">Impact indicator values</h3>
                {update.values.length ? (
                  <ul className="divide-y divide-border">
                    {update.values.map((item) => (
                      <li className="flex flex-wrap justify-between gap-x-3 py-2" key={JSON.stringify([item.kpiName, item.siteName, item.value])}>
                        <span className="break-words">{item.kpiName}{item.siteName ? ` · ${item.siteName}` : ""}</span>
                        <span className="font-semibold tabular-nums">{item.value} {item.unit}</span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-muted-foreground">No indicator values submitted.</p>}
              </section>
              <section className="space-y-2">
                <h3 className="font-semibold">Activities and notes</h3>
                {update.activities.length ? (
                  <ul className="space-y-2">
                    {update.activities.map((item, index) => (
                      <li key={index} className="break-words">
                        <span className="font-medium">{item.title}</span> · {ACTIVITY_STATE_LABELS[item.state]}
                        {item.note ? <p className="text-muted-foreground">{item.note}</p> : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
                <p className="whitespace-pre-wrap break-words text-muted-foreground">{update.notes ?? "No notes submitted."}</p>
              </section>
              <section className="space-y-2">
                <h3 className="font-semibold">Photo evidence</h3>
                {update.evidence.length ? (
                  <ul className="grid gap-3 sm:grid-cols-2">
                    {update.evidence.map((photo) => (
                      <li key={photo.id} className="min-w-0 rounded-lg border border-border p-2">
                        <a href={photo.readUrl} target="_blank" rel="noreferrer" className="break-all text-primary underline underline-offset-2">
                          {photo.fileName} <span className="sr-only">(opens in a new tab)</span>
                        </a>
                        <p className="text-xs text-muted-foreground">{photo.consentForReports ? "Consent given for reports" : "Internal use only"}</p>
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-muted-foreground">No photos attached.</p>}
              </section>
            </CardContent>
          </Card>
          <Card className="min-w-0 shadow-none">
            <CardHeader>
              <CardTitle>Record first check</CardTitle>
              <CardDescription>A pass sends the update to Partnership for final review.</CardDescription>
            </CardHeader>
            <CardContent><FirstCheckForm key={submissionId} submissionId={submissionId} /></CardContent>
          </Card>
        </div>
      ) : <LoadProblem problem="Could not load the field update." href="/progress#first-check" />}
    </>
  );
}
