import Link from "next/link";
import { redirect } from "next/navigation";
import {
  opportunityParamsSchema,
  type CreateProjectOptions, type DonorDecisionDto, type PartnerDetail, type ProposalDto,
} from "@nirman/shared";
import { requireServerSession } from "@/lib/session";
import { FeasibilityRound } from "@/components/requirements/feasibility-round";
import { AskFeasibilityForm, ConvertOpportunityForm } from "@/components/requirements/opportunity-forms";
import { stageLabels } from "@/components/requirements/pipeline-board";
import { ProposalEditor } from "@/components/requirements/proposal-editor";
import { ProposalHistory } from "@/components/requirements/proposal-history";
import { opportunityApiPath, readWorkflow, type OpportunityDetail } from "@/components/requirements/workflow-api";
import { linkClass, panelClass, Tag, WorkflowEmpty, WorkflowPage } from "@/components/requirements/workflow-ui";

type ProposalDetail = { proposal: ProposalDto; donorDecisions?: DonorDecisionDto[] };

export default async function OpportunityPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireServerSession();
  if (user.role === "field" || user.role === "donor") redirect("/forbidden");
  const ops = user.role === "ops";
  const back = ops ? { href: "/feasibility", label: "Feasibility inbox" } : { href: "/pipeline", label: "Opportunity pipeline" };
  const parsed = opportunityParamsSchema.safeParse(await params);
  const path = parsed.success ? opportunityApiPath(parsed.data.id) : null;
  const detail = path ? await readWorkflow<OpportunityDetail>(path) : null;
  if (!path || !detail) {
    return <WorkflowPage title="Opportunity" back={back}><WorkflowEmpty>This opportunity is unavailable.</WorkflowEmpty></WorkflowPage>;
  }

  const { opportunity } = detail;
  const canWrite = user.role === "partnership" && opportunity.ownerId === user.id;
  const canDraft = canWrite && ["NEGOTIATION", "PROPOSAL_SENT", "DECLINED"].includes(opportunity.status);
  const canAsk = canWrite && ["REQUIREMENT", "NEGOTIATION", "DECLINED"].includes(opportunity.status);
  const [proposalDetail, options, partnerDetail] = await Promise.all([
    !ops && detail.proposalId ? readWorkflow<ProposalDetail>(`/api/proposals/${encodeURIComponent(detail.proposalId)}`) : null,
    canWrite ? readWorkflow<CreateProjectOptions>("/api/projects/options") : null,
    !ops ? readWorkflow<{ partner: PartnerDetail }>(`/api/partners/${encodeURIComponent(opportunity.partnerId)}`) : null,
  ]);

  const rounds = [...detail.feasibilityRounds].sort((a, b) => b.round - a.round);
  const proposal = proposalDetail?.proposal ?? null;
  const latestVersion = proposal?.versions.reduce<ProposalDto["versions"][number] | undefined>(
    (latest, version) => !latest || version.versionNo > latest.versionNo ? version : latest, undefined,
  );
  const latestResponse = rounds[0]?.respondedAt ? rounds[0] : undefined;
  const proposalPath = detail.proposalId
    ? `/api/proposals/${encodeURIComponent(detail.proposalId)}/versions`
    : `${path}/proposal`;
  const staff = options?.users.filter(({ role }) => role === "ops") ?? [];

  return (
    <WorkflowPage title={opportunity.title} back={back}>
      <section className={`${panelClass} space-y-3 [overflow-wrap:anywhere]`} aria-labelledby="requirement-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="requirement-heading" className="font-semibold">Donor requirement</h2>
          <Tag>{stageLabels[opportunity.status]}</Tag>
        </div>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          {partnerDetail && <div><dt className="font-semibold">Funder</dt><dd>{partnerDetail.partner.name}</dd></div>}
          <div><dt className="font-semibold">Region</dt><dd>{opportunity.region}</dd></div>
          <div><dt className="font-semibold">Target</dt><dd>{opportunity.targetValue} {opportunity.unit}</dd></div>
          <div><dt className="font-semibold">Period</dt><dd>{opportunity.periodMonths} months</dd></div>
        </dl>
        <p className="whitespace-pre-wrap">{opportunity.targetSummary}</p>
        {opportunity.convertedProjectId && !ops && (
          <Link href={`/projects/${encodeURIComponent(opportunity.convertedProjectId)}`} className={linkClass}>Open project</Link>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="rounds-heading">
        <h2 id="rounds-heading" className="text-lg font-semibold">Feasibility rounds</h2>
        {rounds.length ? rounds.map((round) => (
          <FeasibilityRound key={round.id} round={round}
            assignee={staff.find(({ id }) => id === round.requestedFromId)?.name}
            canRespond={ops && opportunity.status === "FEASIBILITY" && round.requestedFromId === user.id} />
        )) : <WorkflowEmpty>No feasibility rounds yet.</WorkflowEmpty>}
        {canAsk && options && (
          <details className={panelClass}>
            <summary className="cursor-pointer font-semibold">Request a feasibility round</summary>
            <div className="mt-3"><AskFeasibilityForm path={`${path}/feasibility`} staff={staff} /></div>
          </details>
        )}
      </section>

      {!ops && (
        <section className="space-y-3" aria-labelledby="proposals-heading">
          <h2 id="proposals-heading" className="text-lg font-semibold">Proposal versions</h2>
          <ProposalHistory proposal={proposal} donorDecisions={proposalDetail?.donorDecisions ?? []} canSend={canDraft} canRecordDecision={canWrite && opportunity.status === "PROPOSAL_SENT"} />
          {canDraft && latestResponse && (
            <details className={panelClass}>
              <summary className="cursor-pointer font-semibold">Draft a new proposal version</summary>
              <div className="mt-3">
                <ProposalEditor key={latestVersion?.id ?? "first"} path={proposalPath} initial={latestVersion} opportunity={opportunity}
                  feasibility={latestResponse} staff={staff} />
              </div>
            </details>
          )}
        </section>
      )}

      {canWrite && opportunity.status === "APPROVED" && (
        <section className={`${panelClass} space-y-3`} aria-labelledby="convert-heading">
          <h2 id="convert-heading" className="font-semibold">Convert to project</h2>
          <p>The project will use the donor-approved proposal.</p>
          <ConvertOpportunityForm path={path} grants={partnerDetail?.partner.grants.map((grant) => ({ id: grant.id, label: grant.title })) ?? []} />
        </section>
      )}
    </WorkflowPage>
  );
}
