import { redirect } from "next/navigation";
import type { CreateProjectOptions, OpportunityDto, PartnerListItem } from "@nirman/shared";
import { requireServerSession } from "@/lib/session";
import { CreateOpportunityForm } from "@/components/requirements/opportunity-forms";
import { PipelineBoard } from "@/components/requirements/pipeline-board";
import { readWorkflow, readWorkflowList } from "@/components/requirements/workflow-api";
import { panelClass, WorkflowEmpty, WorkflowPage } from "@/components/requirements/workflow-ui";

export default async function PipelinePage() {
  const { user } = await requireServerSession();
  if (user.role !== "partnership" && user.role !== "admin") redirect("/forbidden");

  const opportunities = await readWorkflowList<OpportunityDto, "opportunities">("/api/opportunities", "opportunities");
  const [partners, options] = opportunities && user.role === "partnership"
    ? await Promise.all([
      readWorkflowList<PartnerListItem, "partners">("/api/partners", "partners"),
      readWorkflow<CreateProjectOptions>("/api/projects/options"),
    ])
    : [null, null];

  return (
    <WorkflowPage title="Opportunity pipeline" description="Follow donor requirements from feasibility to confirmed projects.">
      {partners && options && (
        <details className={panelClass}>
          <summary className="cursor-pointer rounded-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-4">
            Record a donor requirement
          </summary>
          <div className="mt-4"><CreateOpportunityForm partners={partners} programs={options.programs} /></div>
        </details>
      )}
      {opportunities?.length
        ? <PipelineBoard opportunities={opportunities} />
        : <WorkflowEmpty>No opportunities are available yet.</WorkflowEmpty>}
    </WorkflowPage>
  );
}
