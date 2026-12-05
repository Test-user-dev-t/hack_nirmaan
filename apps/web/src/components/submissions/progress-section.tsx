import Link from "next/link";
import { formatDate, type SubmissionFormContext, type SubmissionListItem } from "@nirman/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  if (submissions.length === 0) return <p className="text-sm text-slate-600">Nothing submitted yet.</p>;
  return (
    <ul className="divide-y divide-slate-200">
      {submissions.map((item) => (
        <li key={item.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
          <div className="min-w-0 text-sm">
            <Link href={`/projects/${projectId}/submissions/${item.id}`} className="font-medium text-indigo-800 hover:underline">
              {formatDate(item.periodStart)} to {formatDate(item.periodEnd)}
            </Link>
            <p className="text-slate-600">
              {item.submittedByName}, sent {formatDate(item.submittedAt)}
            </p>
            {item.supersedesId ? <p className="text-slate-600">Correction of an earlier submission</p> : null}
            {item.supersededById ? <p className="text-amber-800">Corrected by a newer submission</p> : null}
          </div>
          <StateBadge state={item.state} />
        </li>
      ))}
    </ul>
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
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Submission history</CardTitle>
        </CardHeader>
        <CardContent>
          <History projectId={projectId} submissions={submissions} />
        </CardContent>
      </Card>

      {form ? (
        <Card id="submit">
          <CardHeader>
            <CardTitle>{form.context?.correcting ? "Correct a submission" : "Submit progress"}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {form.context?.correcting ? (
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-sm">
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
              <p role="alert" className="text-sm text-red-700">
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
