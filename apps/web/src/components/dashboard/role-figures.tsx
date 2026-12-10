import { CalendarClock, ClipboardCheck, FolderKanban, Receipt, ShieldAlert, UserPlus } from "lucide-react";
import type { DashboardSummary, Role } from "@nirman/shared";
import { StatCard } from "@/components/ui/stat-card";
import type { DashboardWork } from "./work-data";

export function RoleFigures({ role, work, summary }: {
  role: Role;
  work: DashboardWork | null;
  summary: DashboardSummary;
}) {
  const projectCount = <StatCard label="Projects" value={summary.counts.projects} icon={FolderKanban} tone="indigo" href="/projects" />;
  const reportCount = work && <StatCard label="Overdue reports" value={work.totals.reports} icon={CalendarClock} tone={work.totals.reports ? "red" : "emerald"} href="/calendar" />;
  const coordinatorCount = work && <StatCard label="Active sites without a coordinator" value={work.totals.sites} icon={UserPlus} tone={work.totals.sites ? "amber" : "emerald"} href={work.totals.sites ? "#your-work" : undefined} />;
  return (
    <section aria-label="Work at a glance" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {projectCount}
      {role === "partnership" ? (
        <>
          {work?.counts.reviews != null ? <StatCard label="Final reviews" value={work.counts.reviews} icon={ClipboardCheck} tone={work.counts.reviews ? "amber" : "emerald"} href="/reviews" /> : null}
          {work?.counts.expenses != null ? <StatCard label="Expense bills to check" value={work.counts.expenses} icon={Receipt} tone={work.counts.expenses ? "amber" : "emerald"} href="/reviews?view=expenses" /> : null}
          {reportCount}
        </>
      ) : null}
      {role === "ops" ? (
        <>
          {work?.counts.checks != null ? <StatCard label="Field first checks" value={work.counts.checks} icon={ShieldAlert} tone={work.counts.checks ? "amber" : "emerald"} href="/ops" /> : null}
          {coordinatorCount}
          <StatCard label="Projects with no recent updates" value={summary.counts.staleProjects} icon={CalendarClock} tone={summary.counts.staleProjects ? "amber" : "emerald"} href={summary.counts.staleProjects ? "#needs-attention" : undefined} />
        </>
      ) : null}
      {role === "admin" ? (
        <>
          <StatCard label="Projects needing attention" value={summary.needsAttention.length} icon={ShieldAlert} tone={summary.needsAttention.length ? "amber" : "emerald"} href={summary.needsAttention.length ? "#needs-attention" : undefined} />
          {reportCount}
          {coordinatorCount}
        </>
      ) : null}
    </section>
  );
}
