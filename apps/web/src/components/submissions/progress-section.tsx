import Link from "next/link";
import { formatDate, type SubmissionFormContext, type SubmissionListItem } from "@nirman/shared";
import { Inbox } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { ApiRequestError } from "@/lib/api-error";
import { apiGet } from "@/lib/api-server";
import { StateBadge } from "./state-badge";
import { SubmissionForm } from "./submission-form";

async function loadForm(base: string, corrects: string | undefined) {
  const query = corrects ? `?corrects=${encodeURIComponent(corrects)}` : "";
  try {
    return { context: await apiGet<SubmissionFormContext>(`${base}/form${query}`), problem: null };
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
    <Table caption="Submission history">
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
              {item.supersededById ? <span className="block text-xs text-indigo-900">Corrected by a newer submission</span> : null}
            </TD>
            <TD className="hidden sm:table-cell">{item.submittedByName}</TD>
            <TD className="hidden md:table-cell tabular-nums">{formatDate(item.submittedAt)}</TD>
            <TD>
              <StateBadge state={item.state} />
            </TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}

export async function ProgressSection({
  projectId,
  canSubmit,
  corrects,
}: {
  projectId: string;
  canSubmit: boolean;
  corrects: string | undefined;
}) {
  const base = `/api/projects/${encodeURIComponent(projectId)}/submissions`;
  const [{ submissions }, form] = await Promise.all([
    apiGet<{ submissions: SubmissionListItem[] }>(base),
    canSubmit ? loadForm(base, corrects) : null,
  ]);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Submission history</CardTitle>
          <CardDescription>Only approved updates count towards KPIs and reports.</CardDescription>
        </CardHeader>
        <History projectId={projectId} submissions={submissions} />
        <div className="h-2" />
      </Card>

      {form ? (
        <Card id="submit">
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
              <SubmissionForm key={form.context.correcting?.id ?? "new"} projectId={projectId} context={form.context} />
            ) : (
              <p role="alert" className="text-sm text-indigo-700">
                {form.problem}{" "}
                <Link href={`/projects/${projectId}?tab=progress`} className="text-indigo-800 underline">
                  Back to the form
                </Link>
              </p>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
