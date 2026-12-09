import Link from "next/link";
import { redirect } from "next/navigation";
import type { OpportunityDto } from "@nirman/shared";
import { requireServerSession } from "@/lib/session";
import { FeasibilityRound } from "@/components/requirements/feasibility-round";
import { opportunityApiPath, readWorkflow, readWorkflowList, type OpportunityDetail } from "@/components/requirements/workflow-api";
import { linkClass, WorkflowEmpty, WorkflowPage } from "@/components/requirements/workflow-ui";

export default async function FeasibilityPage() {
  const { user } = await requireServerSession();
  if (user.role !== "ops") redirect("/forbidden");
  // The opportunity list and its details are already scoped by the API to this Operations user.
  const opportunities = await readWorkflowList<OpportunityDto, "opportunities">("/api/opportunities", "opportunities");
  const details = await Promise.all((opportunities ?? []).map(({ id }) => readWorkflow<OpportunityDetail>(opportunityApiPath(id))));
  const rounds = details.flatMap((detail) => detail
    ? detail.feasibilityRounds.map((round) => ({ round, opportunity: detail.opportunity }))
    : []);
  rounds.sort((a, b) => Number(Boolean(a.round.respondedAt)) - Number(Boolean(b.round.respondedAt))
    || b.round.createdAt.localeCompare(a.round.createdAt));

  return (
    <WorkflowPage title="Feasibility inbox" description="Respond to plan-of-action requests assigned to you.">
      {rounds.length ? (
        <ul className="space-y-4">
          {rounds.map(({ round, opportunity }) => (
            <li key={round.id} className="space-y-2">
              <FeasibilityRound round={round} title={opportunity.title}
                canRespond={opportunity.status === "FEASIBILITY" && round.requestedFromId === user.id} />
              <Link className={linkClass} href={`/opportunities/${encodeURIComponent(round.opportunityId)}`}>
                View {opportunity.title}
              </Link>
            </li>
          ))}
        </ul>
      ) : <WorkflowEmpty>No feasibility requests are assigned to you.</WorkflowEmpty>}
    </WorkflowPage>
  );
}
