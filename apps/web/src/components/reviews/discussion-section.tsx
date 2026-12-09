import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import type { CommentsResponse } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CommentsPanel } from "./comments-panel";

/** Comments and blockers on the project's milestones and activities. */
export function DiscussionSection({ projectId, data, canComment, actions }: { projectId: string; data: CommentsResponse; canComment: boolean; actions?: ReactNode }) {
  const openBlockers = data.comments.filter((c) => c.isBlocker && !c.resolvedAt).length;

  return (
    <Card>
      <CardHeader
        actions={<>
          {actions}
          {openBlockers > 0 ? (
            <Badge variant="danger">
              <AlertTriangle aria-hidden="true" />
              {openBlockers} open {openBlockers === 1 ? "blocker" : "blockers"}
            </Badge>
          ) : data.comments.length > 0 ? (
            <Badge variant="success">
              <CheckCircle2 aria-hidden="true" />
              No open blockers
            </Badge>
          ) : null}
        </>}
      >
        <CardTitle>Comments and blockers</CardTitle>
        {canComment ? <CardDescription>Discuss progress or raise blockers on milestones and activities.</CardDescription> : null}
      </CardHeader>
      <CardContent>
        <CommentsPanel projectId={projectId} data={data} canComment={canComment} />
      </CardContent>
    </Card>
  );
}
