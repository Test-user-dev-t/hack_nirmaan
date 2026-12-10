import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, ClipboardCheck, FolderKanban, Plus, Receipt, ShieldAlert, Upload } from "lucide-react";
import {
  CHECKER_ROLES,
  ESCALATED_CHECKER_ROLES,
  EXPENSE_CHECK_ROLES,
  MANAGER_ROLES,
  REVIEWER_ROLES,
  SUBMITTER_ROLES,
  formatDate,
  hasRole,
  homePathFor,
  isStaffRole,
  type CheckQueueItem,
  type DashboardSummary,
  type ExpenseQueueItem,
  type ReviewQueueItem,
} from "@nirman/shared";
import { HealthChip } from "@/components/dashboard/health-chip";
import { KpiBars } from "@/components/dashboard/kpi-bars";
import { YourWork } from "@/components/dashboard/your-work";
import { PortfolioHealth } from "@/components/dashboard/portfolio-health";
import { ProgrammeHealth } from "@/components/dashboard/programme-health";
import { ImpactStrip } from "@/components/dashboard/impact-strip";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

function greeting(): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: process.env.APP_TIME_ZONE || "Asia/Kolkata" }).format(new Date())
  );
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/** Command Center for Nirmaan staff. External roles are forwarded cleanly to /field or /portal. */
export default async function DashboardPage() {
  const { user } = await requireServerSession();
  if (!isStaffRole(user.role)) redirect(homePathFor(user.role));

  const isReviewer = hasRole(user, REVIEWER_ROLES);
  const canSubmit = hasRole(user, SUBMITTER_ROLES);
  const isManager = hasRole(user, MANAGER_ROLES);
  const canCheckField = hasRole(user, [...CHECKER_ROLES, ...ESCALATED_CHECKER_ROLES]);
  const canCheckExpense = hasRole(user, EXPENSE_CHECK_ROLES);

  const [summary, queue, checkQueue, expenseQueue] = await Promise.all([
    apiGet<DashboardSummary>("/api/dashboard/summary"),
    isReviewer ? apiGet<{ queue: ReviewQueueItem[] }>("/api/reviews/queue?limit=50").then((r) => r.queue).catch(() => []) : Promise.resolve([]),
    canCheckField ? apiGet<{ queue: CheckQueueItem[] }>("/api/checks/queue?limit=50").then((r) => r.queue).catch(() => []) : Promise.resolve([]),
    canCheckExpense ? apiGet<{ queue: ExpenseQueueItem[] }>("/api/expense-checks/queue?limit=50").then((r) => r.queue).catch(() => []) : Promise.resolve([]),
  ]);

  const progress = summary.projects.map((project) => ({ project, kpis: project.kpis }));
  const firstName = user.name.split(" ")[0] ?? user.name;
  const escalatedChecks = checkQueue.filter((c) => c.escalated).length;

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={
          <>
            {greeting()}, {firstName}. Data as of {formatDate(summary.today)} — KPI progress reflects verified &amp; approved updates only.
          </>
        }
        actions={
          <>
            {isReviewer ? (
              <Link href="/reviews" className={buttonVariants({ variant: "outline" })}>
                <ClipboardCheck aria-hidden="true" />
                Review queue
                <span className="rounded-full bg-indigo-50 px-1.5 text-xs font-semibold text-indigo-700 tabular-nums">
                  {queue.length}
                  <span className="sr-only"> waiting</span>
                </span>
              </Link>
            ) : null}
            {isManager ? (
              <Link href="/projects/new" className={buttonVariants()}>
                <Plus aria-hidden="true" />
                New project
              </Link>
            ) : (
              <Link href="/ops" className={buttonVariants()}>
                Open operations
                <ArrowRight aria-hidden="true" />
              </Link>
            )}
          </>
        }
      />

      <YourWork
        summary={summary}
        queue={queue}
        checkQueue={checkQueue}
        expenseQueue={expenseQueue}
        isReviewer={isReviewer}
        canSubmit={canSubmit}
        isManager={isManager}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Active projects"
          value={summary.counts.projects}
          icon={FolderKanban}
          tone="indigo"
          href="/projects"
        />
        {isReviewer ? (
          <StatCard
            label="Pending final reviews"
            value={queue.length}
            icon={ClipboardCheck}
            tone={queue.length > 0 ? "amber" : "emerald"}
            href="/reviews"
          />
        ) : null}
        {canCheckField ? (
          <StatCard
            label={escalatedChecks > 0 ? "Escalated field checks" : "Field first checks"}
            value={checkQueue.length}
            icon={ShieldAlert}
            tone={escalatedChecks > 0 ? "red" : checkQueue.length > 0 ? "amber" : "emerald"}
            hint={escalatedChecks > 0 ? `${escalatedChecks} waited 3+ days` : undefined}
            href="/ops"
          />
        ) : null}
        {canCheckExpense ? (
          <StatCard
            label="Expense bill checks"
            value={expenseQueue.length}
            icon={Receipt}
            tone={expenseQueue.length > 0 ? "amber" : "emerald"}
            href="/reviews?view=expenses"
          />
        ) : null}
      </div>

      <PortfolioHealth summary={summary} />
      <ProgrammeHealth groups={summary.programmeHealth} />

      {summary.projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="You are not a member of any project yet. Ask a System Admin or Partnership Manager to assign you."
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
              <Table caption="Projects and their status">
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
                        <Link href={`/projects/${project.id}`} className="font-medium text-slate-900 hover:text-indigo-700">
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
                  <p className="text-sm text-slate-500">Every project is on track.</p>
                ) : (
                  <ul className="space-y-3">
                    {summary.needsAttention.map((project) => (
                      <li key={project.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                        <div className="flex items-start justify-between gap-2">
                          <Link href={`/projects/${project.id}`} className="font-medium text-slate-900 hover:text-indigo-700">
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
