import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import { EXPENSE_CHECK_ROLES, hasRole, formatDate, type ExpenseQueueItem, type ProjectDetail } from "@nirman/shared";
import { ExpenseCheckForm } from "@/components/money/expense-check-form";
import { Money } from "@/components/partners/money";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { handleAccessError } from "@/lib/access";
import { apiGet } from "@/lib/api-server";
import { requirePartnershipViewSession } from "@/lib/manager-page";

export default async function ExpenseQueuePage({ searchParams }: { searchParams: Promise<{ projectId?: string | string[] }> }) {
  const { user } = await requirePartnershipViewSession();
  const canCheck = hasRole(user, EXPENSE_CHECK_ROLES);
  const query = await searchParams;
  const projectId = typeof query.projectId === "string" ? query.projectId : undefined;
  const [{ queue }, projectResponse] = await Promise.all([
    apiGet<{ queue: ExpenseQueueItem[] }>("/api/expense-checks/queue"),
    projectId ? apiGet<{ project: ProjectDetail }>(`/api/projects/${encodeURIComponent(projectId)}`) : null,
  ]).catch(handleAccessError);
  const items = projectId ? queue.filter((item) => item.projectId === projectId) : queue;

  return (
    <>
      <PageHeader
        title="Expense checks"
        description={projectResponse ? projectResponse.project.name : "Reported spending that is awaiting verification."}
        actions={projectId ? (
          <Link href={`/projects/${projectId}?tab=funds`} className={buttonVariants({ variant: "outline" })}>Financial progress</Link>
        ) : undefined}
      />
      {items.length ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {items.map((item) => (
            <Card key={item.expenseId}>
              <CardHeader>
                <CardTitle className="break-words">{item.description}</CardTitle>
                <Link href={`/projects/${item.projectId}?tab=funds`} className="text-sm text-indigo-900 underline">{item.projectName}</Link>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <p><Money currency={item.currency} value={item.amount} /> · {item.category}</p>
                <p className="text-slate-600">{formatDate(item.spentOn)} · Recorded by {item.recordedByName}</p>
                <div className="flex flex-wrap gap-2">
                  <Badge variant={item.state === "queried" ? "warning" : "secondary"}>{item.state === "queried" ? "Queried" : "Unchecked"}</Badge>
                  <Badge variant="secondary">{item.hasBill ? "Bill on file" : "No bill recorded"}</Badge>
                </div>
                {canCheck ? <ExpenseCheckForm projectId={item.projectId} expenseId={item.expenseId} /> : null}
              </CardContent>
            </Card>
          ))}
        </div>
      ) : <EmptyState icon={ClipboardCheck} title="No expenses awaiting a check" description="New reported expenses will appear here when they are ready to check." />}
    </>
  );
}
