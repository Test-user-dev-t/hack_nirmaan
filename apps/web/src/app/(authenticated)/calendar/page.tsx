import { redirect } from "next/navigation";
import {
  MANAGER_ROLES,
  MILESTONE_STATUS_LABELS,
  homePathFor,
  hasRole,
  isStaffRole,
  type FunderPortfolio,
  type ProjectDetail,
  type ProjectListItem,
  type ReportDueRow,
} from "@nirman/shared";
import { CalendarWorkspace, instalmentLabel, type CalendarEventItem } from "@/components/calendar/calendar-workspace";
import { PageHeader } from "@/components/ui/page-header";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export default async function CalendarPage() {
  const { user } = await requireServerSession();
  if (!isStaffRole(user.role)) redirect(homePathFor(user.role));

  const today = new Date().toISOString().slice(0, 10);
  const { projects } = await apiGet<{ projects: ProjectListItem[] }>("/api/projects?limit=100");
  const isManager = hasRole(user, MANAGER_ROLES);

  const [details, duesLists, portfolio] = await Promise.all([
    Promise.all(
      projects.slice(0, 25).map((p) =>
        apiGet<{ project: ProjectDetail }>(`/api/projects/${encodeURIComponent(p.id)}`)
          .then((r) => r.project)
          .catch(() => null)
      )
    ),
    Promise.all(
      projects.slice(0, 25).map((p) =>
        apiGet<{ dues: ReportDueRow[] }>(`/api/projects/${encodeURIComponent(p.id)}/reports/dues`)
          .then((r) => r.dues)
          .catch(() => [])
      )
    ),
    isManager ? apiGet<FunderPortfolio>("/api/partners/portfolio").catch(() => ({ funders: [] })) : Promise.resolve({ funders: [] }),
  ]);

  const events: CalendarEventItem[] = [];

  for (const detail of details) {
    if (!detail) continue;
    for (const m of detail.milestones) {
      events.push({
        id: `m-${m.id}`,
        kind: "milestone",
        date: m.targetDate,
        title: m.title,
        subtitle: "Project milestone",
        href: `/projects/${detail.id}?tab=milestones`,
        projectId: detail.id,
        projectLabel: `${detail.code} · ${detail.name}`,
        statusLabel: MILESTONE_STATUS_LABELS[m.status],
        tone: m.status === "overdue" ? "danger" : m.status === "due_soon" ? "warning" : "secondary",
      });
    }
  }

  for (let i = 0; i < projects.slice(0, 25).length; i++) {
    const proj = projects[i]!;
    const dues = duesLists[i] ?? [];
    for (const d of dues) {
      if (d.cancelledAt) continue;
      events.push({
        id: `due-${d.id}`,
        kind: "report_due",
        date: d.dueOn,
        title: `${d.kindLabel} due`,
        subtitle: `Covers ${d.periodStart} to ${d.periodEnd}`,
        href: `/projects/${proj.id}?tab=reports`,
        projectId: proj.id,
        projectLabel: `${proj.code} · ${proj.name}`,
        statusLabel:
          d.status === "met"
            ? "Issued"
            : d.status === "overdue"
              ? "Overdue"
              : d.status === "due_soon"
                ? "Due soon"
                : "Upcoming",
        tone:
          d.status === "met"
            ? "success"
            : d.status === "overdue"
              ? "danger"
              : d.status === "due_soon"
                ? "warning"
                : "info",
      });
    }
  }

  for (const f of portfolio.funders) {
    if (f.nextInstalment) {
      const ni = f.nextInstalment;
      events.push({
        id: `inst-${ni.instalmentId}`,
        kind: "instalment",
        date: ni.dueOn,
        title: `${ni.label} (${instalmentLabel(ni.outstanding, ni.currency)})`,
        subtitle: `${f.name} · ${ni.grantTitle}`,
        href: `/grants/${ni.grantId}`,
        statusLabel: ni.dueOn < today ? "Tranche overdue" : "Scheduled tranche",
        tone: ni.dueOn < today ? "danger" : "default",
      });
    }
  }

  return (
    <>
      <PageHeader
        title="Schedule & Calendar"
        description="Unified deadlines across project milestones, donor reporting obligations, and expected grant tranches."
      />
      <CalendarWorkspace
        events={events}
        projects={projects.map((p) => ({ id: p.id, label: `${p.code} · ${p.name}` }))}
        today={today}
      />
    </>
  );
}
