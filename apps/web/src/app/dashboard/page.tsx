import Link from "next/link";
import { formatDate, type DashboardSummary, type KpiProgress } from "@nirman/shared";
import { AppHeader } from "@/components/app-header";
import { HealthChip } from "@/components/dashboard/health-chip";
import { KpiBars } from "@/components/dashboard/kpi-bars";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-3xl font-semibold text-slate-900">{value}</p>
        <p className="text-sm text-slate-600">{label}</p>
      </CardContent>
    </Card>
  );
}

/** Dashboard for every signed-in user. Admin sees all projects; others see their own. */
export default async function DashboardPage() {
  const { user } = await requireServerSession();
  const summary = await apiGet<DashboardSummary>("/api/dashboard/summary");
  const progress = await Promise.all(
    summary.projects.map(async (project) => ({
      project,
      kpis: (await apiGet<{ kpis: KpiProgress[] }>(`/api/dashboard/projects/${encodeURIComponent(project.id)}/kpis`)).kpis,
    }))
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <AppHeader user={user} />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <p className="text-sm text-slate-600">
            As of {formatDate(summary.today)}. Progress counts approved updates only.
          </p>
        </div>

        <section aria-label="Summary" className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Projects" value={summary.counts.projects} />
          <Stat label="Milestones due in the next 30 days" value={summary.counts.milestonesDueNext30Days} />
          <Stat label="Overdue milestones" value={summary.counts.overdueMilestones} />
          <Stat label="Projects with no update in 14+ days" value={summary.counts.staleProjects} />
        </section>

        {summary.projects.length === 0 ? (
          <Card>
            <CardContent className="p-6 text-sm text-slate-600">
              You are not a member of any project yet. Ask an admin to add you to one.
            </CardContent>
          </Card>
        ) : (
          <>
            <Card>
              <CardHeader>
                <CardTitle>Needs attention</CardTitle>
              </CardHeader>
              <CardContent>
                {summary.needsAttention.length === 0 ? (
                  <p className="text-sm text-slate-600">Every project is on track.</p>
                ) : (
                  <ul className="divide-y divide-slate-200">
                    {summary.needsAttention.map((project) => (
                      <li key={project.id} className="space-y-1 py-3 text-sm">
                        <div className="flex flex-wrap items-center gap-2">
                          <HealthChip status={project.status} />
                          <Link href={`/projects/${project.id}`} className="font-medium text-teal-800 hover:underline">
                            {project.code} · {project.name}
                          </Link>
                        </div>
                        <ul className="list-disc pl-5 text-slate-700">
                          {project.reasons.map((reason) => (
                            <li key={reason}>{reason}</li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Projects</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs text-slate-500">
                    <tr>
                      <th scope="col" className="py-2 font-medium">Code</th>
                      <th scope="col" className="py-2 font-medium">Name</th>
                      <th scope="col" className="hidden py-2 font-medium sm:table-cell">Partner</th>
                      <th scope="col" className="py-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.projects.map((project) => (
                      <tr key={project.id} className="border-t border-slate-200">
                        <td className="py-2">{project.code}</td>
                        <td className="py-2">
                          <Link href={`/projects/${project.id}`} className="font-medium text-teal-800 hover:underline">
                            {project.name}
                          </Link>
                        </td>
                        <td className="hidden py-2 sm:table-cell">{project.partners.join(", ") || "None"}</td>
                        <td className="py-2"><HealthChip status={project.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>

            <section aria-labelledby="kpi-heading" className="space-y-3">
              <h2 id="kpi-heading" className="text-lg font-semibold">KPI progress</h2>
              <div className="grid gap-4 md:grid-cols-2">
                {progress.map(({ project, kpis }) => (
                  <Card key={project.id}>
                    <CardHeader>
                      <CardTitle className="text-base">{project.code} · {project.name}</CardTitle>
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
      </main>
    </div>
  );
}
