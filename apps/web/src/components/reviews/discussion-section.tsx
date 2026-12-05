import type { CommentsResponse } from "@nirman/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiGet } from "@/lib/api-server";
import { CommentsPanel } from "./comments-panel";

/** Comments and blockers on the project's milestones and activities. */
export async function DiscussionSection({ projectId }: { projectId: string }) {
  const data = await apiGet<CommentsResponse>(`/api/projects/${encodeURIComponent(projectId)}/comments`);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Comments and blockers</CardTitle>
      </CardHeader>
      <CardContent>
        <CommentsPanel projectId={projectId} data={data} />
      </CardContent>
    </Card>
  );
}
