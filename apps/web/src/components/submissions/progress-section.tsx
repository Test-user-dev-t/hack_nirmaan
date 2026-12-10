import Link from "next/link";
import { formatDate, type PageInfo, type SubmissionListItem } from "@nirman/shared";
import { Inbox } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { ApiRequestError } from "@/lib/api-error";
import { apiGet } from "@/lib/api-server";
import { StateBadge } from "./state-badge";
import type { ReportingFormContext } from "./reporting-context";
import { SubmissionForm } from "./submission-form";

async function loadForm(base: string, corrects: string | undefined) {
  const query = corrects ? `?corrects=${encodeURIComponent(corrects)}` : "";
  try {
    return { context: await apiGet<ReportingFormContext>(`${base}/form${query}`), problem: null };
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 400) {
      return { context: null, problem: error.message };
    }
    throw error;
  }
}

function History({ projectId, submissions }: { projectId: string; submissions: SubmissionListItem[] }) {
  if (submissions.length === 0) {
    return (
      <CardContent>
        <EmptyState icon={Inbox} title="Nothing submitted yet" description="Updates sent from the field appear here." />
      </CardContent>
    );
  }
  return (
    <>
    <ul className="space-y-2 px-5 pb-4 sm:hidden">
      {submissions.map((item) => (
        <li key={item.id} className="space-y-2 rounded-lg border border-stone-200 p-3 text-sm">
          <Link href={`/projects/${projectId}/submissions/${item.id}`} className="block font-medium text-blue-700 underline">
            {formatDate(item.periodStart)} to {formatDate(item.periodEnd)}
          </Link>
          <p className="text-slate-600">{item.submittedByName} · {formatDate(item.submittedAt)}</p>
          <StateBadge state={item.state} />
          {item.supersededById ? <p className="text-slate-600">Corrected by a newer submission</p> : null}
          {item.supersedesId ? <p className="text-slate-600">Correction of an earlier submission</p> : null}
        </li>
      ))}
    </ul>
    <div className="hidden sm:block"><Table caption="Submission history">
      <THead>
        <tr>
          <TH>Period</TH>
          <TH className="hidden sm:table-cell">Sent by</TH>
          <TH className="hidden md:table-cell">Sent on</TH>
          <TH>State</TH>
        </tr>
      </THead>
      <TBody>
        {submissions.map((item) => (
          <TR key={item.id}>
            <TD>
              <Link href={`/projects/${projectId}/submissions/${item.id}`} className="font-medium text-slate-900 hover:text-indigo-700">
                {formatDate(item.periodStart)} to {formatDate(item.periodEnd)}
              </Link>
              {item.supersedesId ? <span className="block text-xs text-slate-500">Correction of an earlier submission</span> : null}
              {item.supersededById ? <span className="block text-xs text-amber-700">Corrected by a newer submission</span> : null}
            </TD>
            <TD className="hidden sm:table-cell">{item.submittedByName}</TD>
            <TD className="hidden md:table-cell tabular-nums">{formatDate(item.submittedAt)}</TD>
            <TD>
              <StateBadge state={item.state} />
            </TD>
          </TR>
        ))}
      </TBody>
    </Table></div>
    </>
  );
}

export async function ProgressSection({
  projectId,
  canSubmit,
  userId,
  corrects,
  cursor,
}: {
  projectId: string;
  canSubmit: boolean;
  userId: string;
  cursor?: string;
  corrects: string | undefined;
}) {
  const base = `/api/projects/${encodeURIComponent(projectId)}/submissions`;
  const [{ submissions, page }, form] = await Promise.all([
    apiGet<{ submissions: SubmissionListItem[]; page: PageInfo }>(cursor ? `${base}?cursor=${encodeURIComponent(cursor)}` : base),
    canSubmit ? loadForm(base, corrects) : null,
  ]);

  return (
    <div className="space-y-6">
      {form ? (
        <Card id="submit" className="scroll-mt-24">
          <CardHeader>
            <CardTitle>{form.context?.correcting ? "Correct a submission" : "Submit progress"}</CardTitle>
            <CardDescription>Send this period&rsquo;s numbers, activity status and photos for review.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {form.context?.correcting ? (
              <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-900">
                <p>This sends a new submission. The earlier one stays in the history.</p>
                {form.context.correcting.photoCount > 0 ? (
                  <p>Its photos stay with it. Add any photos the correction needs again.</p>
                ) : null}
                <Link href={`/projects/${projectId}?tab=progress`} className="text-indigo-800 underline">
                  Cancel correction
                </Link>
              </div>
            ) : null}
            {form.context ? (
              <SubmissionForm key={form.context.correcting?.id ?? "new"} projectId={projectId} userId={userId} context={form.context} />
            ) : (
              <Alert variant="error" role="alert">
                {form.problem}{" "}
                <Link href={`/projects/${projectId}?tab=progress`} className="text-indigo-800 underline">
                  Back to the form
                </Link>
              </Alert>
            )}
          </CardContent>
        </Card>
      ) : null}
      <Card id="submission-history" className="scroll-mt-24">
        <CardHeader>
          <CardTitle>Submission history</CardTitle>
          <CardDescription>Only approved updates count towards KPIs and reports.</CardDescription>
        </CardHeader>
        <History projectId={projectId} submissions={submissions} />
        {page.nextCursor || cursor ? (
          <CardContent className="flex flex-wrap gap-2">
            {cursor ? <Link href={`/projects/${projectId}?tab=progress#submission-history`} className={buttonVariants({ variant: "outline" })}>Newest updates</Link> : null}
            {page.nextCursor ? <Link href={`/projects/${projectId}?tab=progress&cursor=${encodeURIComponent(page.nextCursor)}#submission-history`} className={buttonVariants({ variant: "outline" })}>Older updates</Link> : null}
          </CardContent>
        ) : null}
      </Card>

    </div>
  );
}
