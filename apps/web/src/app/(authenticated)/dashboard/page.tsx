import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, FolderKanban, Plus, Upload } from "lucide-react";
import { MANAGER_ROLES, SUBMITTER_ROLES, formatDate, hasRole, homePathFor, isStaffRole, type DashboardSummary } from "@nirman/shared";
import { HealthChip } from "@/components/dashboard/health-chip";
import { KpiBars } from "@/components/dashboard/kpi-bars";
import { YourWork } from "@/components/dashboard/your-work";
import { PortfolioHealth } from "@/components/dashboard/portfolio-health";
import { ProgrammeHealth } from "@/components/dashboard/programme-health";
import { ImpactStrip } from "@/components/dashboard/impact-strip";
import { RoleFigures } from "@/components/dashboard/role-figures";
import type { DashboardWork } from "@/components/dashboard/work-data";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { ApiRequestError } from "@/lib/api-error";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export default async function DashboardPage() {
  const { user } = await requireServerSession();
  if (!isStaffRole(user.role)) redirect(homePathFor(user.role));

  const [summary, work] = await Promise.all([
    apiGet<DashboardSummary>("/api/dashboard/summary"),
    apiGet<DashboardWork>("/api/dashboard/work").catch((error: unknown) => {
      if (error instanceof ApiRequestError && (error.status === 401 || error.status === 403)) throw error;
      return null;
    }),
  ]).catch((error: unknown) => {
    if (error instanceof ApiRequestError && error.status === 403) redirect("/forbidden");
    if (error instanceof ApiRequestError && error.status === 401) redirect("/login");
    throw error;
  });

  const canSubmit = hasRole(user, SUBMITTER_ROLES);
  const canCreate = hasRole(user, MANAGER_ROLES);
  const progress = summary.projects.map((project) => ({ project, kpis: project.kpis }));

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`Project figures as of ${formatDate(summary.today)}.`}
        primaryAction={(
          <Link href={canCreate ? "/projects/new" : "/ops"} className={buttonVariants()}>
            {canCreate ? <><Plus aria-hidden="true" /> New project</> : <>Open operations <ArrowRight aria-hidden="true" /></>}
          </Link>
        )}
      />

      <YourWork work={work} />
      <PortfolioHealth summary={summary} />
      {user.role !== "ops" ? <ProgrammeHealth groups={summary.programmeHealth} /> : null}
      <RoleFigures role={user.role} work={work} summary={summary} />

      {summary.projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description={user.role === "admin" ? "Create a project to start tracking work." : "Ask a System Admin or Partnership Manager to add you to a project."}
        />
      ) : (
        <>
          <div className="grid gap-6 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader
                actions={
                  <Link href="/projects" className="inline-flex items-center gap-1 text-sm font-medium text-indigo-700 hover:text-indigo-900">
                    All projects <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                }
              >
                <CardTitle>Projects</CardTitle>
                <CardDescription>Computed from milestone dates, targets, and the latest update.</CardDescription>
              </CardHeader>
              <Table caption="Projects and their status" mobileCards={
                <ul className="grid gap-3 px-4 pb-4 sm:grid-cols-2">
                  {summary.projects.map((project) => (
                    <li key={project.id} className="space-y-2 rounded-lg border border-slate-200 p-3">
                      <div className="flex flex-wrap items-start gap-2">
                        <Link href={`/projects/${project.id}`} className="min-w-0 flex-1 break-words font-medium text-indigo-700 underline-offset-4 hover:underline">{project.name}</Link>
                        <HealthChip status={project.status} />
                      </div>
                      <p className="break-words text-xs text-slate-600">{project.code} · {project.programme?.name ?? "No programme"}</p>
                      <p className="break-words text-xs text-slate-600">Last update {project.latestSubmissionAt ? formatDate(project.latestSubmissionAt) : "not yet sent"}</p>
                      {canSubmit ? (
                        <Link href={`/projects/${project.id}?tab=progress#submit`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                          <Upload aria-hidden="true" /> Submit progress
                        </Link>
                      ) : null}
                    </li>
                  ))}
                </ul>
              }>
                <THead>
                  <tr>
                    <TH>Project</TH>
                    <TH className="hidden md:table-cell">Partner</TH>
                    <TH className="hidden sm:table-cell">Last update</TH>
                    <TH>Status</TH>
                    {canSubmit ? <TH className="text-right"><span className="sr-only">Actions</span></TH> : null}
                  </tr>
                </THead>
                <TBody>
                  {summary.projects.map((project) => (
                    <TR key={project.id}>
                      <TD>
                        <Link href={`/projects/${project.id}`} className="break-words font-medium text-slate-900 hover:text-indigo-700">
                          {project.name}
                        </Link>
                        <span className="block font-mono text-xs text-slate-500">{project.code}</span>
                        <span className="block text-xs text-slate-600">{project.programme?.name ?? "No programme"}</span>
                      </TD>
                      <TD className="hidden md:table-cell">{project.partners.join(", ") || "None"}</TD>
                      <TD className="hidden sm:table-cell tabular-nums">
                        {project.latestSubmissionAt ? formatDate(project.latestSubmissionAt) : "None yet"}
                      </TD>
                      <TD>
                        <HealthChip status={project.status} />
                      </TD>
                      {canSubmit ? (
                        <TD className="text-right">
                          <Link
                            href={`/projects/${project.id}?tab=progress#submit`}
                            className={buttonVariants({ variant: "outline", size: "sm" })}
                            aria-label={`Submit progress for ${project.name}`}
                          >
                            <Upload aria-hidden="true" />
                            <span className="hidden md:inline">Submit progress</span>
                          </Link>
                        </TD>
                      ) : null}
                    </TR>
                  ))}
                </TBody>
              </Table>
              <div className="h-2" />
            </Card>

            <Card id="needs-attention" className="scroll-mt-6">
              <CardHeader>
                <CardTitle>Needs attention</CardTitle>
                <CardDescription>Most serious risks first.</CardDescription>
              </CardHeader>
              <CardContent>
                {summary.needsAttention.length === 0 ? (
                  <p className="text-sm text-slate-600">Every project is on track.</p>
                ) : (
                  <ul className="space-y-3">
                    {summary.needsAttention.map((project) => (
                      <li key={project.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <Link href={`/projects/${project.id}`} className="break-words font-medium text-slate-900 hover:text-indigo-700">
                            <span className="block font-mono text-xs font-normal text-slate-500">{project.code}</span>
                            {project.name}
                          </Link>
                          <HealthChip status={project.status} />
                        </div>
                        <ul className="mt-2 space-y-1 text-slate-600">
                          {project.reasons.map((reason) => (
                            <li key={reason} className="flex gap-2">
                              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-slate-400" aria-hidden="true" />
                              {reason}
                            </li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          <ImpactStrip
            byProject={summary.projects.map((p) => ({ projectId: p.id, projectName: p.name, kpis: p.kpis }))}
            partnerCount={new Set(summary.projects.flatMap((p) => p.partners)).size}
          />

          <section aria-labelledby="kpi-heading" className="space-y-4">
            <div>
              <h2 id="kpi-heading" className="text-lg font-semibold text-slate-900">KPI progress</h2>
              <p className="text-sm text-slate-500">Approved totals against commitment targets. Tick marks show planned progress by today.</p>
            </div>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {progress.map(({ project, kpis }) => (
                <Card key={project.id}>
                  <CardHeader actions={<HealthChip status={project.status} />}>
                    <p className="font-mono text-xs font-medium text-slate-500">{project.code}</p>
                    <CardTitle>
                      <Link href={`/projects/${project.id}`} className="hover:text-indigo-700">{project.name}</Link>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <KpiBars kpis={kpis} />
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        </>
      )}
    </>
  );
}
