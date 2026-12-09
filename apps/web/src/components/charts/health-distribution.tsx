import { AlertTriangle, CircleCheck, Clock, FolderOpen, TrendingDown, type LucideIcon } from "lucide-react";
import { PROJECT_HEALTH_LABELS, type ProjectHealth } from "@nirman/shared";
import { DashboardEmpty, DashboardStatus } from "./dashboard-ui";
import { Donut } from "./recharts";

const groups: { status: ProjectHealth; tone: number; icon: LucideIcon }[] = [
  { status: "on_track", tone: 0, icon: CircleCheck },
  { status: "behind_plan", tone: 1, icon: TrendingDown },
  { status: "stale", tone: 2, icon: Clock },
  { status: "overdue", tone: 3, icon: AlertTriangle },
];

export function ProjectHealthChip({ status }: { status: ProjectHealth }) {
  const group = groups.find((group) => group.status === status)!;
  return <DashboardStatus icon={group.icon} tone={group.tone}>{PROJECT_HEALTH_LABELS[status]}</DashboardStatus>;
}

export function HealthDistribution({ statuses }: { statuses: (ProjectHealth | null)[] }) {
  if (!statuses.length) return <DashboardEmpty icon={FolderOpen}>No projects to display</DashboardEmpty>;
  const points = groups.map(({ status, tone }) => ({
    label: PROJECT_HEALTH_LABELS[status],
    value: statuses.filter((item) => item === status).length,
    tone,
  }));
  const unreported = statuses.filter((item) => item === null).length;
  if (unreported) points.push({ label: "Unavailable", value: unreported, tone: 4 });

  return (
    <div className="flex flex-wrap items-center justify-center gap-4 sm:justify-start">
      <Donut name="Portfolio health distribution" groups={points} total={statuses.length} />
      <ul className="min-w-32 flex-1 space-y-2 text-sm">
        {groups.map(({ status }, index) => (
          <li key={status} className="flex flex-wrap items-center justify-between gap-2">
            <ProjectHealthChip status={status} />
            <strong className="tabular-nums">{points[index].value}</strong>
          </li>
        ))}
        {unreported ? <li className="flex justify-between gap-2"><span>Unavailable</span><strong>{unreported}</strong></li> : null}
      </ul>
    </div>
  );
}
