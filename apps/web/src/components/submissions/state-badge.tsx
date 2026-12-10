import { CheckCircle2, Clock, RotateCcw } from "lucide-react";
import { SUBMISSION_STATE_LABELS, type SubmissionState } from "@nirman/shared";
import { Badge, type BadgeProps } from "@/components/ui/badge";

const STYLES: Record<SubmissionState, { variant: BadgeProps["variant"]; Icon: typeof Clock }> = {
  submitted: { variant: "secondary", Icon: Clock },
  approved: { variant: "default", Icon: CheckCircle2 },
  changes_requested: { variant: "warning", Icon: RotateCcw },
};

export function StateBadge({ state }: { state: SubmissionState }) {
  const { variant, Icon } = STYLES[state];
  return (
    <Badge variant={variant}>
      <Icon aria-hidden="true" />
      {SUBMISSION_STATE_LABELS[state]}
    </Badge>
  );
}
