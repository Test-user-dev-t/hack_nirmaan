import Link from "next/link";
import { formatDate } from "@nirman/shared";
import { HealthChip } from "@/components/dashboard/health-chip";
import type { ProjectWork } from "@/components/ops/work-types";

function WaitingLink({ count, label, href }: { count: number; label: string; href: string }) {
  return count > 0 ? <li><Link href={href} className="font-medium text-blue-700 underline">{count} {label}</Link></li> : null;
}

export function ProjectGlance({ work }: { work: ProjectWork }) {
  const base = `/projects/${work.projectId}`;
  const next = work.nextMilestone;
  const overdue = work.overdueMilestones.length + work.overdueActivities.length;
  const updates = work.firstChecks + work.finalReviews + work.corrections.length;
  return (
    <section aria-label="Project at a glance" className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-stone-200 bg-stone-200 sm:grid-cols-3">
      <div className="space-y-2 bg-white p-4">
        <h2 className="text-sm font-semibold">Project health</h2>
        <HealthChip status={work.health} />
        {work.healthReason ? <p className="text-sm text-slate-600">{work.healthReason}</p> : null}
      </div>
      <div className="space-y-2 bg-white p-4">
        <h2 className="text-sm font-semibold">Next milestone</h2>
        {next ? (
          <p className="text-sm text-slate-600">
            <Link href={`${base}?tab=plan#milestone-${next.id}`} className="block font-medium text-blue-700 underline">{next.title}</Link>
            Due {formatDate(next.due)}
          </p>
        ) : <p className="text-sm text-slate-600">No upcoming milestone.</p>}
      </div>
      <div className="col-span-2 space-y-2 bg-white p-4 sm:col-span-1">
        <h2 className="text-sm font-semibold">What’s waiting</h2>
        {updates + work.blockers.length + overdue + work.queriedExpenses.length + work.unassignedSites.length === 0 ? (
          <p className="text-sm text-slate-600">Nothing needs attention.</p>
        ) : (
          <ul className="flex flex-wrap gap-x-3 gap-y-1 text-sm sm:block sm:space-y-1">
            <WaitingLink count={work.firstChecks} label="awaiting first check" href={`${base}?tab=progress`} />
            <WaitingLink count={work.finalReviews} label="awaiting final review" href={`${base}?tab=progress`} />
            <WaitingLink count={work.corrections.length} label="to correct" href={`${base}?tab=progress`} />
            <WaitingLink count={work.blockers.length} label={work.blockers.length === 1 ? "open blocker" : "open blockers"} href={`${base}?tab=overview#project-blockers`} />
            <WaitingLink count={overdue} label="overdue" href={`${base}?tab=plan`} />
            <WaitingLink count={work.unassignedSites.length} label="sites without a coordinator" href={`${base}?tab=plan#project-sites`} />
            <WaitingLink count={work.queriedExpenses.length} label="expenses queried" href={`${base}?tab=funds#expense-${work.queriedExpenses[0]?.id}`} />
          </ul>
        )}
      </div>
    </section>
  );
}
