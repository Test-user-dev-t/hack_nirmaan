import { Circle, CircleAlert, CircleCheck, CircleDot, ClipboardList } from "lucide-react";
import type { TaskDto } from "@/lib/api-types/tasks";
import { DashboardEmpty, DashboardPanel, dashboardMuted } from "./dashboard-ui";
import { ProgressRing, StatusBars } from "./progress";

export const taskStages = {
  TODO: { label: "To do", icon: Circle, tone: 4 },
  IN_PROGRESS: { label: "In progress", icon: CircleDot, tone: 1 },
  BLOCKED: { label: "Blocked", icon: CircleAlert, tone: 3 },
  DONE: { label: "Done", icon: CircleCheck, tone: 0 },
};

export function TaskSummary({ items, title = "Assigned task status" }: { items: TaskDto[]; title?: string }) {
  const totals = { TODO: 0, IN_PROGRESS: 0, BLOCKED: 0, DONE: 0 };
  for (const { status } of items) totals[status] += 1;
  const percent = items.length ? Math.round(totals.DONE / items.length * 100) : 0;
  const rows = (Object.keys(taskStages) as (keyof typeof taskStages)[]).map((status) => ({
    ...taskStages[status], value: totals[status],
  }));
  return (
    <DashboardPanel title={title}>
      {items.length ? (
        <div className="flex flex-wrap items-center gap-4">
          <div className="min-w-0 space-y-1">
            <ProgressRing value={percent} center={`${percent}%`} label={`${totals.DONE} of ${items.length} assigned tasks completed`} />
            <p className={`text-xs ${dashboardMuted}`}>{totals.DONE} of {items.length} done</p>
          </div>
          <div className="min-w-40 flex-1"><StatusBars name="Assigned tasks by status" rows={rows} /></div>
        </div>
      ) : <DashboardEmpty icon={ClipboardList}>No tasks assigned to you</DashboardEmpty>}
    </DashboardPanel>
  );
}
