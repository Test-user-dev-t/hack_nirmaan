import { formatAmount, formatDate, type DonorDecisionDto, type ProposalDto, type ProposalVersionDto } from "@nirman/shared";
import { DecisionEvidence, DonorDecisionForm, MarkSentForm, ProposalExports } from "./proposal-actions";
import { panelClass, Tag, WorkflowEmpty } from "./workflow-ui";

function ProposalContent({ version }: { version: ProposalVersionDto }) {
  const milestones = new Map(version.milestones.map(({ key, title }) => [key, title]));
  return (
    <details className="rounded-lg border border-[#003C7A]/25 p-3">
      <summary className="cursor-pointer font-semibold">View proposal content</summary>
      <div className="mt-3 grid gap-4">
        <div><h4 className="font-semibold">Need assessment</h4><p className="whitespace-pre-wrap">{version.needAssessment}</p></div>
        <div><h4 className="font-semibold">Objectives</h4><p className="whitespace-pre-wrap">{version.objectives}</p></div>
        <div>
          <h4 className="font-semibold">Milestones</h4>
          {version.milestones.length ? (
            <ul className="list-disc pl-5">{version.milestones.map((milestone) => (
              <li key={milestone.key}>{milestone.title} · {formatDate(milestone.targetDate)}</li>
            ))}</ul>
          ) : <p>No milestones.</p>}
        </div>
        <div>
          <h4 className="font-semibold">Line items</h4>
          {version.lineItems.length ? (
            <ul className="list-disc pl-5">{version.lineItems.map((item, index) => (
              <li key={index}>
                {item.title} · {milestones.get(item.milestoneKey)} · {formatDate(item.startDate)} to {formatDate(item.dueDate)} · ₹{formatAmount(item.budgetAmount)}
              </li>
            ))}</ul>
          ) : <p>No line items.</p>}
        </div>
        <div>
          <h4 className="font-semibold">Cash flow</h4>
          {version.cashflow.length ? (
            <ul className="list-disc pl-5">{version.cashflow.map((item, index) => (
              <li key={index}>{item.label} · ₹{formatAmount(item.amount)} · {formatDate(item.dueOn)}</li>
            ))}</ul>
          ) : <p>No instalments.</p>}
        </div>
      </div>
    </details>
  );
}

export function ProposalHistory({ proposal, donorDecisions, canSend, canRecordDecision }: {
  proposal: ProposalDto | null;
  donorDecisions: DonorDecisionDto[];
  canSend: boolean;
  canRecordDecision: boolean;
}) {
  if (!proposal?.versions.length) return <WorkflowEmpty>No proposal versions have been saved.</WorkflowEmpty>;
  const path = `/api/proposals/${encodeURIComponent(proposal.id)}`;
  const versions = [...proposal.versions].sort((a, b) => b.versionNo - a.versionNo);

  const sentVersion = versions.find(({ sentToDonorAt }) => sentToDonorAt);

  return (
    <ol className="space-y-3">
      {versions.map((version) => {
        const decisions = donorDecisions.filter((item) => item.subjectId === version.id && item.subjectType === "PROPOSAL");
        return (
          <li key={version.id} className={`${panelClass} space-y-3 [overflow-wrap:anywhere]`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">Version {version.versionNo}</h3>
              <Tag>{version.sentToDonorAt ? `Sent ${formatDate(version.sentToDonorAt)}` : "Draft"}</Tag>
            </div>
            <p className="text-sm">Saved {formatDate(version.createdAt)}</p>
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div><dt className="font-semibold">Target</dt><dd>{version.targetValue} {version.unit}</dd></div>
              <div><dt className="font-semibold">Budget</dt><dd>₹{formatAmount(version.budget)}</dd></div>
              <div><dt className="font-semibold">Timeline</dt><dd>{formatDate(version.timeline.startDate)} to {formatDate(version.timeline.endDate)}</dd></div>
              <div className="capitalize">
                <dt className="font-semibold">Reporting cadence</dt>
                <dd>{version.cadence.frequency.toLowerCase()} · due on day {version.cadence.dayOfPeriod} of the following month</dd>
              </div>
            </dl>
            <ProposalContent version={version} />
            <ProposalExports path={path} version={version} />
            {decisions.length > 0 && (
              <ul className="space-y-3 border-t border-[#003C7A]/25 pt-3" aria-label="Recorded donor decisions">
                {decisions.map((decision) => (
                  <li key={decision.id} className="space-y-1">
                    <Tag>{decision.decision === "APPROVED" ? "Approved by donor" : "Declined by donor"}</Tag>
                    <p>{decision.decidedByName} · {formatDate(decision.decidedOn)}</p>
                    {decision.note && <p className="whitespace-pre-wrap">{decision.note}</p>}
                    <p className="text-sm">Recorded {formatDate(decision.createdAt)}</p>
                    <DecisionEvidence blobKey={decision.evidenceBlobKey} />
                  </li>
                ))}
              </ul>
            )}
            {canSend && !version.sentToDonorAt && version === versions[0] && <MarkSentForm path={path} versionId={version.id} />}
            {canRecordDecision && version === sentVersion && !decisions.length && (
              <details className="rounded-lg border border-[#003C7A]/25 p-3">
                <summary className="cursor-pointer font-semibold">Record the donor’s decision</summary>
                <div className="mt-3"><DonorDecisionForm path={path} versionId={version.id} /></div>
              </details>
            )}
          </li>
        );
      })}
    </ol>
  );
}
