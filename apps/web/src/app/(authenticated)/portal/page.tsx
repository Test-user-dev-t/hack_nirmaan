import Link from "next/link";
import { ArrowRight, Building2, FileText, Lock } from "lucide-react";
import { DONOR_STANDING_LINE, formatDate } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { reportPeriod } from "@/components/portal/report-list";
import type { PortalOverview } from "@/components/portal/types";
import { VerifiedIndicators } from "@/components/portal/verified-indicators";
import { formatInr } from "@/lib/format";
import { getPortalData } from "./data";

export default async function DonorPortalPage() {
  const overview = await getPortalData<PortalOverview>("/api/donor/overview");
  const partnerLabel = overview.partners.map((partner) => partner.name).join(" & ");
  const firstActionId = overview.reportActions[0]?.id;

  return (
    <>
      <PageHeader
        title={partnerLabel || "Funder portal"}
        description={`${overview.projectCount} funded ${overview.projectCount === 1 ? "project" : "projects"} · ${overview.grantCount} ${overview.grantCount === 1 ? "grant" : "grants"}`}
        meta={!overview.canSeeFinancials ? <Badge variant="secondary"><Lock aria-hidden="true" /> Impact-only view</Badge> : null}
        actions={<Link href="/portal/reports" className={buttonVariants({ variant: "outline" })}><FileText aria-hidden="true" /> Issued reports</Link>}
      />
      <section aria-labelledby="portal-actions">
        <Card className="border-l-4 border-l-indigo-600">
          <CardHeader>
            <CardTitle id="portal-actions">For your attention</CardTitle>
            {!firstActionId ? <CardDescription>You’re up to date. Reports to acknowledge and replies from Nirmaan will appear here.</CardDescription> : null}
          </CardHeader>
          {firstActionId ? (
            <CardContent>
              <ul className="divide-y divide-slate-200">
                {overview.reportActions.map((report) => (
                  <li key={report.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 [overflow-wrap:anywhere]">
                    <div className="min-w-0 space-y-1">
                      <p className="font-medium text-slate-900">{report.projectName}</p>
                      <p className="text-sm text-slate-600">{reportPeriod(report)} · Version {report.versionNo}</p>
                      <div className="flex flex-wrap gap-2">
                        {!report.acknowledgedAt ? <Badge variant="warning">Acknowledgement needed</Badge> : null}
                        {report.questionStatus === "reply_available" ? <Badge variant="info">Reply from Nirmaan</Badge> : null}
                      </div>
                    </div>
                    <Link
                      href={`/portal/reports/${report.id}${report.acknowledgedAt ? "#questions" : ""}`}
                      className={buttonVariants({ variant: report.id === firstActionId ? "default" : "outline" })}
                    >
                      {report.acknowledgedAt ? "Read reply" : "Review report"}
                      <span className="sr-only"> for {report.projectName}, {reportPeriod(report)}, version {report.versionNo}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          ) : null}
        </Card>
      </section>
      <section aria-labelledby="portal-projects" className="space-y-4">
        <div className="space-y-1">
          <h2 id="portal-projects" className="text-xl font-semibold text-slate-900">Funded projects</h2>
          <p className="max-w-2xl text-sm text-slate-600">{DONOR_STANDING_LINE}</p>
        </div>
        {overview.projects.length ? overview.projects.map((project) => (
          <Card key={project.id} className="[overflow-wrap:anywhere]">
            <CardHeader actions={
              <Link href={`/portal/projects/${project.id}`} className={buttonVariants({ variant: "outline" })}>
                Inspect impact<span className="sr-only"> for {project.name}</span> <ArrowRight aria-hidden="true" />
              </Link>
            }>
              <h3 className="text-base font-semibold text-slate-900">{project.name}</h3>
              <CardDescription>{[project.location, project.lastVerifiedOn && `Verified ${formatDate(project.lastVerifiedOn)}`].filter(Boolean).join(" · ") || "No verified updates yet"}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-slate-700">
                {project.grants.map((grant) => (
                  <li key={grant.id} className="rounded-md bg-slate-100 px-2.5 py-1">
                    {grant.title}{grant.amountCommitted !== null ? ` · ${formatInr(grant.amountCommitted, grant.currency)}` : ""}
                  </li>
                ))}
              </ul>
              <VerifiedIndicators indicators={project.indicators} />
              <div className="border-t border-slate-200 pt-3 text-sm text-slate-600">
                {project.latestReport ? (
                  <Link href={`/portal/reports/${project.latestReport.id}`} className="font-medium text-indigo-700 [[data-theme=dark]_&]:text-indigo-200 underline underline-offset-4">
                    Latest report<span className="sr-only"> for {project.name}</span> · Issued {formatDate(project.latestReport.issuedOn)}
                  </Link>
                ) : "No reports issued for this project yet"}
              </div>
            </CardContent>
          </Card>
        )) : (
          <EmptyState icon={Building2} title="No funded projects yet" description="Projects will appear here when Nirmaan links them to your grant." />
        )}
      </section>
    </>
  );
}
