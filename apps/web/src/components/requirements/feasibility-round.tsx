import { formatAmount, formatDate, type FeasibilityRoundDto } from "@nirman/shared";
import { panelClass, Tag } from "./workflow-ui";
import { RespondFeasibilityForm } from "./opportunity-forms";

export function FeasibilityRound({ round, canRespond, title, assignee }: {
  round: FeasibilityRoundDto;
  canRespond?: boolean;
  title?: string;
  assignee?: string;
}) {
  return (
    <article className={`${panelClass} space-y-3 [overflow-wrap:anywhere]`}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{title ? `${title} · ` : ""}Round {round.round}</h3>
        <Tag>{round.respondedAt ? "Responded" : "Awaiting response"}</Tag>
      </header>
      <p className="text-sm">Requested {formatDate(round.createdAt)}{assignee ? ` · Assigned to ${assignee}` : ""}</p>
      <p className="whitespace-pre-wrap">{round.askNote}</p>
      {round.respondedAt && (
        <div className="space-y-2 border-t border-[#003C7A]/25 pt-3">
          <p className="font-semibold">Response from {formatDate(round.respondedAt)}</p>
          <dl className="grid gap-2 text-sm sm:grid-cols-3">
            <div><dt className="font-semibold">Feasible target</dt><dd>{round.feasibleTarget ?? "—"}</dd></div>
            <div><dt className="font-semibold">Budget estimate</dt><dd>{round.budgetEstimate === null ? "—" : `₹${formatAmount(round.budgetEstimate)}`}</dd></div>
            <div><dt className="font-semibold">Timeline</dt><dd>{round.timelineMonths ?? "—"} months</dd></div>
          </dl>
          <div><p className="font-semibold">Resources needed</p><p className="whitespace-pre-wrap">{round.resourcesNeeded}</p></div>
          <p className="whitespace-pre-wrap">{round.response}</p>
        </div>
      )}
      {canRespond && !round.respondedAt && <RespondFeasibilityForm round={round} />}
    </article>
  );
}
