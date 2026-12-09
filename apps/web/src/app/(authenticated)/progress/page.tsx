import { redirect } from "next/navigation";
import { idSchema } from "@nirman/shared";
import { FirstCheckView } from "@/components/ops/first-check-view";
import { ProgressBoard } from "@/components/ops/progress-board";
import { ProgressEditor } from "@/components/ops/progress-editor";
import { requireOperations } from "@/components/ops/server-data";

export default async function ProgressPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireOperations();
  const { taskId, projectId, check, corrects, submit } = await searchParams;
  const task = idSchema.safeParse(taskId).data;
  const project = idSchema.safeParse(projectId).data;
  const checkId = idSchema.safeParse(check).data;
  const correction = idSchema.safeParse(corrects).data;
  if ((taskId !== undefined && !task) || (projectId !== undefined && !project) ||
      (check !== undefined && (!checkId || !project)) || (corrects !== undefined && (!correction || !project))) {
    redirect("/progress");
  }
  if (checkId && project) return <FirstCheckView projectId={project} submissionId={checkId} />;
  if (task || project || submit === "1") {
    return <ProgressEditor taskId={task} projectId={project} corrects={task ? undefined : correction} userId={user.id} />;
  }
  return <ProgressBoard name={user.name} />;
}
