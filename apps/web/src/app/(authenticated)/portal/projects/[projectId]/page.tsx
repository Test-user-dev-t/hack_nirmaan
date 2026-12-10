import Link from "next/link";
import { formatAmount, formatDate } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { PhotoGallery } from "@/components/portal/photo-gallery";
import { ReportList } from "@/components/portal/report-list";
import type { PortalProject, PortalReportPage } from "@/components/portal/types";
import { VerifiedIndicators } from "@/components/portal/verified-indicators";
import { formatInr } from "@/lib/format";
import { getPortalData } from "../../data";

export default async function DonorProjectPage({ params, searchParams }: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ cursor?: string }>;
}) {
  const [{ projectId }, { cursor }] = await Promise.all([params, searchParams]);
  const id = encodeURIComponent(projectId);
  const query = new URLSearchParams({ projectId, limit: "10" });
  if (cursor) query.set("cursor", cursor);
  const [{ project }, reports] = await Promise.all([
    getPortalData<{ project: PortalProject }>(`/api/donor/projects/${id}`),
    getPortalData<PortalReportPage>(`/api/donor/reports?${query}`),
  ]);

  const money = project.money;

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Funder portal", href: "/portal" }, { label: "Project" }]}
        title={project.name}
        description={[project.location, `${formatDate(project.startDate)} to ${formatDate(project.endDate)}`].filter(Boolean).join(" · ")}
      />
      {project.description ? <p className="max-w-3xl text-sm leading-relaxed text-slate-700 [overflow-wrap:anywhere]">{project.description}</p> : null}
      <nav aria-label="Project sections" className="flex flex-wrap gap-x-4 gap-y-2 text-sm font-medium text-indigo-700 [[data-theme=dark]_&]:text-indigo-200 print:hidden">
        <Link className="underline underline-offset-4" href="#results">Verified results</Link>
        <Link className="underline underline-offset-4" href="#milestones">Milestones</Link>
        <Link className="underline underline-offset-4" href="#photos">Photos</Link>
        <Link className="underline underline-offset-4" href="#reports">Issued reports</Link>
        {money ? <Link className="underline underline-offset-4" href="#financials">Financial utilisation</Link> : null}
      </nav>
      <Card id="results">
        <CardHeader><CardTitle>Verified indicators</CardTitle></CardHeader>
        <CardContent>
          <VerifiedIndicators indicators={project.indicators} details />
          {project.targetChanges.length ? (
            <details className="mt-4 rounded-lg border border-slate-200 p-3 text-sm text-slate-700">
              <summary className="cursor-pointer font-medium text-slate-900">Target changes</summary>
              <ul className="mt-3 space-y-3 [overflow-wrap:anywhere]">
                {project.targetChanges.map((change) => (
                  <li key={`${change.kpiName}-${change.version}`}>
                    <p className="font-medium">{change.kpiName} · {formatDate(change.changedOn)}</p>
                    <p>{formatAmount(change.fromTarget)} to {formatAmount(change.toTarget)} {change.unit} · Deadline changed from {formatDate(change.fromDeadline)} to {formatDate(change.toDeadline)}</p>
                    <p>{change.reason}</p>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </CardContent>
      </Card>
      <Card id="milestones">
        <CardHeader><CardTitle>Milestones</CardTitle></CardHeader>
        <CardContent>
          {project.milestones.length ? (
            <ul className="divide-y divide-slate-200">
              {project.milestones.map((milestone, index) => (
                <li key={index} className="flex flex-wrap justify-between gap-2 py-3 first:pt-0 last:pb-0 [overflow-wrap:anywhere]">
                  <div className="min-w-0 space-y-1">
                    <p className="font-medium text-slate-900">{milestone.title}</p>
                    <p className="text-sm text-slate-600">Due {formatDate(milestone.targetDate)} · {milestone.activitiesCompleted} of {milestone.activitiesTotal} activities verified complete</p>
                  </div>
                  <Badge className="self-start" variant={milestone.done ? "success" : "secondary"}>{milestone.done ? "Completed" : "Open"}</Badge>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-slate-600">No milestones have been set.</p>}
        </CardContent>
      </Card>
      <Card id="photos">
        <CardHeader><CardTitle>Photos shared with consent</CardTitle></CardHeader>
        <CardContent><PhotoGallery photos={project.photos} empty="No verified photos have been shared for this project." /></CardContent>
      </Card>
      {money ? (
        <Card id="financials">
          <CardHeader><CardTitle>Financial utilisation</CardTitle></CardHeader>
          <CardContent>
            <dl className="grid gap-3 sm:grid-cols-3">
              {[
                ["Allocated from your grants", money.allocated],
                ["Received from your grants", money.received],
                ["Verified project spending", money.spent],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <dt className="text-sm text-slate-600">{label}</dt>
                  <dd className="font-semibold tabular-nums text-slate-900">{formatInr(value, money.currency)}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
      ) : null}
      <section id="reports" aria-labelledby="project-reports" className="space-y-3">
        <h2 id="project-reports" className="text-xl font-semibold text-slate-900">Issued reports</h2>
        <ReportList result={reports} path={`/portal/projects/${id}`} cursor={cursor} />
      </section>
    </>
  );
}
