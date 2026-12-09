import { BadgeCheck, ClipboardList, Hourglass, RotateCcw } from "lucide-react";
import { DashboardEmpty } from "./dashboard-ui";
import { reviewCounts } from "./activity-data";
import { StatusBars } from "./progress";

export function ReviewPipeline({ counts }: { counts: ReturnType<typeof reviewCounts> }) {
  if (!Object.values(counts).some(Boolean)) return <DashboardEmpty icon={ClipboardList}>No updates to review</DashboardEmpty>;
  return (
    <StatusBars name="Current submission review states" centered rows={[
      { label: "Awaiting checks", value: counts.submitted, icon: Hourglass, tone: 1 },
      { label: "Changes requested", value: counts.changes_requested, icon: RotateCcw, tone: 2 },
      { label: "Approved", value: counts.approved, icon: BadgeCheck, tone: 0 },
    ]} />
  );
}
