import Link from "next/link";
import { formatAmount, formatDate, type LineItemBudgetDto, type ProjectListItem } from "@nirman/shared";
import { readWorkflowList } from "@/components/requirements/workflow-api";
import { linkClass, panelClass, Tag, WorkflowEmpty, WorkflowPage } from "@/components/requirements/workflow-ui";

// The oversight API returns the facts behind each flag. Thresholds stay on the server.
type OversightFlag = { projectId: string } & (
  | { kind: "BUDGET_WARNING" | "BUDGET_OVERRUN"; lineItem: LineItemBudgetDto }
  | { kind: "SPEND_WITHOUT_EVIDENCE" | "QUERIED_EXPENSE"; expenseId: string; amount: string }
  | { kind: "REPEATED_CHANGE_REQUESTS"; count: number }
  | { kind: "OVERDUE_REPORT"; reportDueId: string; dueOn: string }
);

function flagDisplay(flag: OversightFlag): { key: string; title: string; message: string } {
  switch (flag.kind) {
    case "BUDGET_WARNING":
    case "BUDGET_OVERRUN":
      return {
        key: flag.lineItem.activityId,
        title: flag.kind === "BUDGET_OVERRUN" ? "Budget at or over limit" : "Budget nearing limit",
        message: `${flag.lineItem.title} · ₹${formatAmount(flag.lineItem.spentAmount)} spent of ₹${formatAmount(flag.lineItem.budgetAmount ?? "0")}`,
      };
    case "SPEND_WITHOUT_EVIDENCE":
    case "QUERIED_EXPENSE":
      return {
        key: flag.expenseId,
        title: flag.kind === "SPEND_WITHOUT_EVIDENCE" ? "Expense without evidence" : "Queried expense",
        message: `Amount ₹${formatAmount(flag.amount)}`,
      };
    case "REPEATED_CHANGE_REQUESTS":
      return { key: flag.projectId, title: "Repeated change requests", message: `${flag.count} change requests in the past 90 days` };
    case "OVERDUE_REPORT":
      return { key: flag.reportDueId, title: "Overdue report", message: `Was due ${formatDate(flag.dueOn)}` };
  }
}

export default async function OversightPage() {
  const flags = await readWorkflowList<OversightFlag, "flags">("/api/oversight/flags", "flags");
  const projects = flags?.length ? await readWorkflowList<ProjectListItem, "projects">("/api/projects", "projects") : null;
  const projectNames = new Map(projects?.map(({ id, name }) => [id, name]));

  return (
    <WorkflowPage title="Oversight flags" description="Review flagged spending, change requests and reporting deadlines.">
      {flags?.length ? (
        <ul className="grid gap-3 lg:grid-cols-2">
          {flags.map((flag) => {
            const { key, title, message } = flagDisplay(flag);
            return (
              <li key={`${flag.kind}-${key}`} className={`${panelClass} space-y-2 [overflow-wrap:anywhere]`}>
                <h2><Tag>{title}</Tag></h2>
                <p className="whitespace-pre-wrap">{message}</p>
                <Link className={linkClass} href={`/projects/${encodeURIComponent(flag.projectId)}`}>
                  {projectNames.get(flag.projectId) ?? "Open project"}
                </Link>
              </li>
            );
          })}
        </ul>
      ) : <WorkflowEmpty>No oversight flags to review.</WorkflowEmpty>}
    </WorkflowPage>
  );
}
