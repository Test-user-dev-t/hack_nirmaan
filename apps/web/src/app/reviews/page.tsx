import Link from "next/link";
import { redirect } from "next/navigation";
import { REVIEWER_ROLES, formatDate, hasRole, type ReviewQueueItem } from "@nirman/shared";
import { AppHeader } from "@/components/app-header";
import { Card, CardContent } from "@/components/ui/card";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export default async function ReviewQueuePage() {
  const { user } = await requireServerSession();
  if (!hasRole(user, REVIEWER_ROLES)) redirect("/forbidden");
  const { queue } = await apiGet<{ queue: ReviewQueueItem[] }>("/api/reviews/queue");

  return (
    <div className="min-h-screen bg-slate-50">
      <AppHeader user={user} />
      <main className="mx-auto max-w-5xl space-y-4 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-semibold">Review queue</h1>
        <p className="text-sm text-slate-600">Submissions waiting for a decision, oldest first.</p>
        {queue.length === 0 ? (
          <p className="text-sm text-slate-600">Nothing is waiting for review.</p>
        ) : (
          <ul className="space-y-3">
            {queue.map((item) => (
              <li key={item.submissionId}>
                <Card>
                  <CardContent className="space-y-1 p-4 text-sm">
                    <p className="text-xs text-slate-500">{item.projectCode} · {item.projectName}</p>
                    <Link
                      href={`/projects/${item.projectId}/submissions/${item.submissionId}`}
                      className="font-medium text-teal-800 hover:underline"
                    >
                      {formatDate(item.periodStart)} to {formatDate(item.periodEnd)}
                      {item.isCorrection ? " (correction)" : ""}
                    </Link>
                    <p className="text-slate-600">{item.submittedByName}, sent {formatDate(item.submittedAt)}</p>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
