import { AlertTriangle, CheckCircle2 } from "lucide-react";
import type { CommentsResponse } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiGet } from "@/lib/api-server";
import { CommentsPanel } from "./comments-panel";

/** Comments and blockers on the project's milestones and activities. */
export async function DiscussionSection({ projectId, readOnly = false }: { projectId: string; readOnly?: boolean }) {
  const data = await apiGet<CommentsResponse>(`/api/projects/${encodeURIComponent(projectId)}/comments`);
  const openBlockers = data.comments.filter((c) => c.isBlocker && !c.resolvedAt).length;

  return (
    <Card>
      <CardHeader
        actions={
          openBlockers > 0 ? (
            <Badge variant="danger">
              <AlertTriangle aria-hidden="true" />
              {openBlockers} open {openBlockers === 1 ? "blocker" : "blockers"}
            </Badge>
          ) : data.comments.length > 0 ? (
            <Badge variant="success">
              <CheckCircle2 aria-hidden="true" />
              No open blockers
            </Badge>
          ) : undefined
        }
      >
        <CardTitle>Comments and blockers</CardTitle>
        <CardDescription>Discuss progress or raise blockers on milestones and activities.</CardDescription>
      </CardHeader>
      <CardContent>
        <CommentsPanel projectId={projectId} data={data} readOnly={readOnly} />
      </CardContent>
    </Card>
  );
}
