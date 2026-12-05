import { SUBMISSION_STATE_LABELS, type SubmissionState } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";

const STYLES: Record<SubmissionState, string> = {
  submitted: "bg-slate-100 text-slate-800",
  approved: "bg-emerald-100 text-emerald-800",
  changes_requested: "bg-amber-100 text-amber-900",
};

export function StateBadge({ state }: { state: SubmissionState }) {
  return <Badge className={STYLES[state]}>{SUBMISSION_STATE_LABELS[state]}</Badge>;
}
