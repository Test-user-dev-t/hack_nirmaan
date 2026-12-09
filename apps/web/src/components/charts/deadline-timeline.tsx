import Link from "next/link";
import { Banknote, CalendarClock, ClipboardList, FileText, Flag, ListChecks } from "lucide-react";
import { formatDate } from "@nirman/shared";
import type { CalendarItem } from "@/lib/api-types/calendar";
import { cn } from "@/lib/utils";
import { chartTones, dashboardLink, dashboardMuted, DashboardEmpty } from "./dashboard-ui";

const kinds = {
  REPORT_DUE: { icon: FileText, label: "Report", tone: 0 },
  INSTALMENT: { icon: Banknote, label: "Instalment", tone: 1 },
  MILESTONE: { icon: Flag, label: "Milestone", tone: 2 },
  TASK: { icon: ClipboardList, label: "Task", tone: 3 },
  ACTIVITY: { icon: ListChecks, label: "Activity", tone: 4 },
};

export function DeadlineTimeline({ items }: { items: CalendarItem[] }) {
  if (!items.length) return <DashboardEmpty icon={CalendarClock}>No deadlines in the next 30 days</DashboardEmpty>;
  return (
    <ol className="ml-3 space-y-3.5 border-l border-[var(--dashboard-line)]">
      {items.map((item) => {
        const { icon: Icon, label, tone } = kinds[item.kind];
        return (
          <li key={`${item.kind}:${item.id}`} className="relative flex flex-wrap items-baseline justify-between gap-x-2 pl-5 text-sm">
            <Icon className="absolute top-0 -left-2.5 size-5 rounded-sm bg-[var(--dashboard-card)] p-0.5" style={{ color: chartTones[tone] }} aria-hidden="true" />
            <div className="min-w-0">
              <Link href={item.href} className={dashboardLink}>{item.title}</Link>
              <p className={cn(dashboardMuted, "break-words text-xs")}>{label} · {item.projectName}</p>
            </div>
            <time dateTime={item.date} className={cn(dashboardMuted, "text-xs tabular-nums")}>{formatDate(item.date)}</time>
          </li>
        );
      })}
    </ol>
  );
}
