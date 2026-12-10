import Link from "next/link";
import { redirect } from "next/navigation";
import { reportPeriodSchema, toDateOnly, type ProjectDetail } from "@nirman/shared";
import { ReportGenerator } from "@/components/reports/report-generator";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { ApiRequestError } from "@/lib/api-error";
import { getOr404, requireManagerSession } from "@/lib/manager-page";

export default async function ScheduledReportPage({ params, searchParams }: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ periodStart?: string | string[]; periodEnd?: string | string[] }>;
}) {
  await requireManagerSession();
  const { projectId } = await params;
  const { project } = await getOr404<{ project: ProjectDetail }>(`/api/projects/${encodeURIComponent(projectId)}`).catch((error: unknown) => {
    if (error instanceof ApiRequestError && error.status === 403) redirect("/forbidden");
    throw error;
  });

  const period = reportPeriodSchema.safeParse(await searchParams);
  return (
    <>
      <PageHeader title="New donor report"
        crumbs={[{ label: "Partners", href: "/partners" }, { label: "Reports due", href: "/partners/reports" }, { label: project.name }]}
        description="Preview the approved figures, edit the wording, then generate a version to share with the funder." />
      {period.success ? (
        <Card><CardContent className="pt-6">
          <ReportGenerator key={`${projectId}-${toDateOnly(period.data.periodStart)}-${toDateOnly(period.data.periodEnd)}`}
            projectId={project.id} defaultPeriod={{ periodStart: toDateOnly(period.data.periodStart), periodEnd: toDateOnly(period.data.periodEnd) }} />
        </CardContent></Card>
      ) : (
        <Alert role="alert" variant="error" title="Choose a report deadline">
          <Link className="underline" href="/partners/reports">Open Reports due to pick a project and period.</Link>
        </Alert>
      )}
    </>
  );
}
