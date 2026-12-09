import Link from "next/link";
import { formatDate } from "@nirman/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiGet } from "@/lib/api-server";
import { INTERACTION_LABELS } from "@/components/projects/interaction-labels";
import { AcknowledgeButton } from "@/components/workflow/acknowledge-button";
import { conversationHref, type InteractionList } from "@/components/workflow/endpoints";
import { loadWorkflow } from "@/components/workflow/load";
import { WorkflowState } from "@/components/workflow/state";

export async function NeedsAcknowledgement({ cursor }: { cursor?: string }) {
  const query = cursor ? `?${new URLSearchParams({ cursor })}` : "";
  const result = await loadWorkflow(apiGet<InteractionList>(`/api/me/unacknowledged${query}`));
  const next = result.state === "ready" ? result.data.page?.nextCursor : null;
  return <Card id="needs-acknowledgement" className="min-w-0 scroll-mt-4 border-nirmaan-blue/20 text-nirmaan-blue">
    <CardHeader><CardTitle>Needs my acknowledgement</CardTitle></CardHeader>
    <CardContent className="space-y-3">
      {result.state === "ready" && result.data.items.length ? (
        <ul className="divide-y divide-nirmaan-blue/20">
          {result.data.items.map((item) => {
            const href = item.projectId ? conversationHref(item.projectId, item.id) : item.opportunityId ? `/opportunities/${encodeURIComponent(item.opportunityId)}` : undefined;
            return <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0 break-words">
                <p className="text-sm font-semibold">{INTERACTION_LABELS[item.type]} · {formatDate(item.occurredAt)}</p>
                <p className="line-clamp-3 whitespace-pre-wrap text-sm">{item.summary}</p>
                {href ? <Link href={href} className="text-sm underline">Open conversation</Link> : null}
              </div>
              <AcknowledgeButton id={item.id} />
            </li>;
          })}
        </ul>
      ) : <WorkflowState state={result.state === "ready" ? "empty" : result.state} empty="You have no interactions to acknowledge." error="Could not load your acknowledgements. Refresh to try again." />}
      {cursor || next ? <div className="flex flex-wrap gap-4">
        {cursor ? <Link href="/dashboard#needs-acknowledgement" className="text-sm underline">Latest interactions</Link> : null}
        {next ? <Link href={`/dashboard?${new URLSearchParams({ ackCursor: next })}#needs-acknowledgement`} className="text-sm underline">Older interactions</Link> : null}
      </div> : null}
    </CardContent>
  </Card>;
}
