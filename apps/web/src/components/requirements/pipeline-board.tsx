import Link from "next/link";
import { OPPORTUNITY_STATUSES, type OpportunityDto, type OpportunityStatus } from "@nirman/shared";
import { linkClass } from "./workflow-ui";

export const stageLabels: Record<OpportunityStatus, string> = {
  REQUIREMENT: "Requirement",
  FEASIBILITY: "Feasibility",
  NEGOTIATION: "Negotiation",
  PROPOSAL_SENT: "Proposal sent",
  APPROVED: "Approved",
  DECLINED: "Declined",
  CONVERTED: "Converted",
};

export function PipelineBoard({ opportunities }: { opportunities: OpportunityDto[] }) {
  return (
    <div role="region" aria-label="Opportunity stages" tabIndex={0}
      className="grid min-w-0 grid-cols-1 items-start gap-3 rounded-sm pb-2 focus-visible:outline-2 focus-visible:outline-[#003C7A] sm:auto-cols-[minmax(12rem,1fr)] sm:grid-flow-col sm:grid-cols-none sm:overflow-x-auto">
      {OPPORTUNITY_STATUSES.map((status) => {
        const items = opportunities.filter((item) => item.status === status);
        return (
          <section key={status} aria-labelledby={`stage-${status}`}
            className="min-w-0 overflow-hidden rounded-xl border border-[#003C7A]/30 bg-white">
            <h2 id={`stage-${status}`} className="flex justify-between gap-2 bg-[#003C7A] px-3 py-2 font-semibold text-white">
              {stageLabels[status]} <span aria-label={`${items.length} opportunities`}>{items.length}</span>
            </h2>
            {items.length ? (
              <ul className="space-y-2 p-2">
                {items.map((item) => (
                  <li key={item.id} className="rounded-lg border border-[#003C7A]/25">
                    <Link href={`/opportunities/${encodeURIComponent(item.id)}`}
                      className={`block min-h-11 break-words p-3 ${linkClass} no-underline hover:underline focus-visible:outline-offset-[-2px]`}>
                      <span className="block">{item.title}</span>
                      <span className="mt-1 block text-sm font-normal">{item.region} · {item.targetValue} {item.unit}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="p-3 text-sm">No opportunities at this stage.</p>}
          </section>
        );
      })}
    </div>
  );
}
