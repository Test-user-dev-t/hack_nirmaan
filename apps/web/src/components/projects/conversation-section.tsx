import Link from "next/link";
import {
  formatDate, interactionQuerySchema, INTERACTION_TYPES, type AuthenticatedUser, type InteractionDto, type ProjectMemberDto,
} from "@nirman/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { apiGet } from "@/lib/api-server";
import { AcknowledgeButton } from "@/components/workflow/acknowledge-button";
import { AttachmentLink } from "@/components/workflow/actions";
import { conversationHref, interactionApi, projectApi, type InteractionList } from "@/components/workflow/endpoints";
import { loadWorkflow } from "@/components/workflow/load";
import { WorkflowState } from "@/components/workflow/state";
import { INTERACTION_LABELS } from "./interaction-labels";
import { LogInteraction } from "./log-interaction";

const occurrenceTime = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata",
});

function InteractionEntry({ item, userId, names }: {
  item: InteractionDto;
  userId: string;
  names: Map<string, string>;
}) {
  const myAck = item.acknowledgements.find((ack) => ack.userId === userId);

  return <li id={`interaction-${item.id}`} className="scroll-mt-6 space-y-2 py-4 first:pt-0 last:pb-0">
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
      <h3 className="font-semibold">{INTERACTION_LABELS[item.type]}</h3>
      <time dateTime={item.occurredAt}>{occurrenceTime.format(new Date(item.occurredAt))} IST</time>
      {names.get(item.authorId) ? <span>Logged by {names.get(item.authorId)}</span> : null}
    </div>
    {item.participants.length ? <p className="break-words text-sm">Participants · {item.participants.join(", ")}</p> : null}
    <p className="whitespace-pre-wrap break-words">{item.summary}</p>
    {item.attachments.map((key) => <AttachmentLink key={key} blobKey={key} readPath={`${interactionApi(item.id)}/attachments/read-url`} />)}
    {item.acknowledgements.length ? <ul aria-label="Acknowledgements" className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
      {item.acknowledgements.map((ack) => <li key={ack.userId} className="break-all">
        {ack.userId === userId ? "You" : names.get(ack.userId) ?? "Project member"} · {ack.acknowledgedAt ? `Acknowledged ${formatDate(ack.acknowledgedAt)}` : "Awaiting acknowledgement"}
      </li>)}
    </ul> : null}
    {myAck && !myAck.acknowledgedAt ? <AcknowledgeButton id={item.id} /> : null}
  </li>;
}

export async function ConversationSection({ projectId, user, type, cursor }: {
  projectId: string;
  user: AuthenticatedUser;
  type: unknown;
  cursor: unknown;
}) {
  const query = interactionQuerySchema.safeParse({ type, cursor });
  const typeFilter = query.success ? query.data.type : undefined;
  const params = new URLSearchParams();
  if (typeFilter) params.set("type", typeFilter);
  if (query.success && query.data.cursor) params.set("cursor", query.data.cursor);
  const base = projectApi(projectId);
  const [result, memberList] = await Promise.all([
    loadWorkflow(apiGet<InteractionList>(`${base}/interactions?${params}`)),
    loadWorkflow(apiGet<{ members: ProjectMemberDto[] }>(`${base}/members`)),
  ]);
  const href = conversationHref(projectId);
  const members = memberList.state === "ready" ? memberList.data.members : [];
  const names = new Map(members.map(({ userId, name }) => [userId, name]));
  const next = result.state === "ready" ? result.data.page?.nextCursor : null;
  const canLog = user.role === "ops" || user.role === "partnership";

  return <div className="grid min-w-0 items-start gap-4 text-nirmaan-blue xl:grid-cols-[1fr_minmax(18rem,24rem)]">
    <Card className="min-w-0 border-nirmaan-blue/20">
      <CardHeader><CardTitle>Conversation</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <nav aria-label="Filter conversations by type" className="flex flex-wrap gap-2">
          {[undefined, ...INTERACTION_TYPES].map((option) => (
            <Link key={option ?? "all"} href={option ? `${href}&type=${option}` : href}
              aria-current={option === typeFilter ? "page" : undefined}
              className={buttonVariants({ variant: option === typeFilter ? "default" : "outline", size: "sm" })}>
              {option ? INTERACTION_LABELS[option] : "All types"}
            </Link>
          ))}
        </nav>
        {result.state === "ready" && result.data.items.length ? (
          <ul className="divide-y divide-nirmaan-blue/20">
            {result.data.items.map((item) => <InteractionEntry key={item.id} item={item} userId={user.id} names={names} />)}
          </ul>
        ) : <WorkflowState state={result.state === "ready" ? "empty" : result.state} empty={typeFilter ? "No interactions of this type." : "No interactions logged yet."} error="Could not load the conversation. Refresh to try again." />}
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {query.success && query.data.cursor ? <Link href={typeFilter ? `${href}&type=${typeFilter}` : href} className="text-sm underline">Latest interactions</Link> : null}
          {next ? <Link href={`${href}&${new URLSearchParams({ ...(typeFilter ? { type: typeFilter } : {}), cursor: next })}`} className="text-sm underline">Older interactions</Link> : null}
        </div>
      </CardContent>
    </Card>
    {canLog && result.state === "ready" ? <Card className="min-w-0 border-nirmaan-blue/20">
      <CardHeader><CardTitle>Log an interaction</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        {memberList.state === "error" || memberList.state === "forbidden" ?
          <WorkflowState state={memberList.state} empty="" error="Could not load people for mentions." /> : null}
        <LogInteraction projectId={projectId} members={members.filter((member) =>
          !member.disabledAt && member.userId !== user.id && (member.orgRole === "ops" || member.orgRole === "partnership")
        )} />
      </CardContent>
    </Card> : null}
  </div>;
}
