import { CheckCircle2, CircleDashed, PauseCircle, PlayCircle, XCircle } from "lucide-react";
import type { ProjectStatus } from "@nirman/shared";
import { Badge, type BadgeProps } from "@/components/ui/badge";

const STYLE: Record<ProjectStatus, { variant: BadgeProps["variant"]; Icon: typeof PlayCircle }> = {
  DRAFT: { variant: "secondary", Icon: CircleDashed },
  ACTIVE: { variant: "info", Icon: PlayCircle },
  ON_HOLD: { variant: "warning", Icon: PauseCircle },
  COMPLETED: { variant: "success", Icon: CheckCircle2 },
  CANCELLED: { variant: "secondary", Icon: XCircle },
};

/** The project's lifecycle state (set by staff), with icon and word. */
export function ProjectStatusBadge({ status, label }: { status: ProjectStatus; label: string }) {
  const { variant, Icon } = STYLE[status];
  return (
    <Badge variant={variant}>
      <Icon aria-hidden="true" />
      {label}
    </Badge>
  );
}
