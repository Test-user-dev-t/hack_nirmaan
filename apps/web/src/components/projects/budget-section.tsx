import { formatDate, type LineItemBudgetDto, type ProjectBudgetDto, type ProjectDetail } from "@nirman/shared";
import { moneyLabel } from "@/components/partners/money";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiGet } from "@/lib/api-server";
import { loadWorkflow } from "@/components/workflow/load";
import { WorkflowState } from "@/components/workflow/state";
import { timelineRows } from "./line-items-timeline";

const STATUS: Record<LineItemBudgetDto["status"], string> = {
  UNBUDGETED: "No budget set",
  ON_TRACK: "Under 80%",
  WARNING: "Near budget (80%+)",
  OVERRUN: "At or over budget (100%+)",
};

function Amounts({ planned, spent }: { planned: string | null; spent: string }) {
  return <dl className="grid grid-cols-2 gap-3 text-sm tabular-nums">
    <div><dt>Planned</dt><dd className="font-semibold">{planned === null ? "No budget set" : moneyLabel("INR", planned)}</dd></div>
    <div><dt>Actual</dt><dd className="font-semibold">{moneyLabel("INR", spent)}</dd></div>
  </dl>;
}

function Budget({ budget }: { budget: ProjectBudgetDto }) {
  return <div className="grid gap-4 lg:grid-cols-2">
    {budget.milestones.map((milestone) => (
      <Card key={milestone.milestoneId} className="min-w-0 border-nirmaan-blue/20 text-nirmaan-blue">
        <CardHeader><CardTitle className="break-words">{milestone.title}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <Amounts planned={milestone.budgetAmount} spent={milestone.spentAmount} />
          {milestone.lineItems.length ? (
            <ul className="divide-y divide-nirmaan-blue/20 border-t border-nirmaan-blue/20">
              {milestone.lineItems.map((item) => (
                <li key={item.activityId} className="space-y-2 py-3 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="min-w-0 break-words font-semibold">{item.title}</h3>
                    <span className={`rounded-full border border-nirmaan-blue px-2 py-0.5 text-xs font-semibold ${item.status === "OVERRUN" ? "bg-nirmaan-blue text-white" : item.status === "WARNING" ? "bg-nirmaan-yellow" : "bg-white"}`}>
                      {STATUS[item.status]}
                    </span>
                  </div>
                  <Amounts planned={item.budgetAmount} spent={item.spentAmount} />
                </li>
              ))}
            </ul>
          ) : <p className="text-sm">No line items in this milestone.</p>}
        </CardContent>
      </Card>
    ))}
  </div>;
}

function Timeline({ project, budget }: { project: ProjectDetail; budget: ProjectBudgetDto }) {
  const items = budget.milestones.flatMap(({ lineItems }) => lineItems);
  if (!items.length) return <WorkflowState state="empty" empty="No line items to show on the timeline." error="" />;

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: process.env.APP_TIME_ZONE || "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const completed = new Set(project.milestones.flatMap(({ activities }) => activities.filter(({ status }) => status === "COMPLETED").map(({ id }) => id)));
  const { start, end, rows } = timelineRows(project.startDate, project.endDate, items);
  return <Card className="min-w-0 border-nirmaan-blue/20 text-nirmaan-blue">
    <CardHeader><CardTitle>Line items timeline</CardTitle></CardHeader>
    <CardContent>
      {start && end ? <p className="mb-3 flex flex-wrap justify-between gap-2 text-sm font-medium"><span>{formatDate(start)}</span><span>{formatDate(end)}</span></p> : null}
      <ol className="divide-y divide-nirmaan-blue/20">
        {rows.map(({ item, columns }) => {
          const overdue = item.dueDate && item.dueDate.slice(0, 10) < today && !completed.has(item.activityId);
          return <li key={item.activityId} className="grid min-w-0 items-center gap-2 py-3 sm:grid-cols-[minmax(9rem,1fr)_minmax(0,3fr)]">
            <div className="min-w-0 break-words">
              <h3 className="text-sm font-semibold">{item.title}</h3>
              <p className="text-xs">{item.startDate ? formatDate(item.startDate) : "Start date missing"} · {item.dueDate ? formatDate(item.dueDate) : "End date missing"}</p>
              {overdue ? <span className="mt-1 inline-block rounded bg-nirmaan-yellow px-2 text-xs font-semibold">Overdue</span> : null}
            </div>
            {columns ? <div aria-hidden="true" className="grid h-4 grid-cols-[repeat(100,minmax(0,1fr))] rounded border border-nirmaan-blue/40 bg-white">
              <span className="min-w-0 rounded-sm border border-nirmaan-blue bg-nirmaan-yellow" style={{ gridColumn: columns }} />
            </div> : null}
          </li>;
        })}
      </ol>
    </CardContent>
  </Card>;
}

export async function BudgetSection({ project, timeline }: { project: ProjectDetail; timeline: boolean }) {
  const result = await loadWorkflow(apiGet<ProjectBudgetDto>(`/api/projects/${encodeURIComponent(project.id)}/budget`));
  const title = timeline ? "Line items timeline" : "Project budget";
  if (result.state !== "ready" || !result.data.milestones.length) return <Card className="text-nirmaan-blue">
    <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
    <CardContent><WorkflowState state={result.state === "ready" ? "empty" : result.state} empty="No line-item budget has been recorded yet." error={`Could not load ${title.toLowerCase()}. Refresh to try again.`} /></CardContent>
  </Card>;

  if (timeline) return <Timeline project={project} budget={result.data} />;
  return <section className="space-y-4 text-nirmaan-blue" aria-labelledby="budget-title">
    <h2 id="budget-title" className="text-lg font-semibold">{title}</h2>
    <Budget budget={result.data} />
  </section>;
}
