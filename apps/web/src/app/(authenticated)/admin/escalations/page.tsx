import Link from "next/link";
import { formatDate, type EscalationDto, type PeopleOptions, type ProjectListItem } from "@nirman/shared";
import { ResolveEscalationForm } from "@/components/requirements/admin-forms";
import { readWorkflow, readWorkflowList } from "@/components/requirements/workflow-api";
import { linkClass, panelClass, Tag, WorkflowEmpty, WorkflowPage } from "@/components/requirements/workflow-ui";

export default async function EscalationsPage() {
  const [open, resolved] = await Promise.all([
    readWorkflowList<EscalationDto, "items">("/api/escalations?status=OPEN", "items"),
    readWorkflowList<EscalationDto, "items">("/api/escalations?status=RESOLVED", "items"),
  ]);
  const [projects, people] = open?.length || resolved?.length
    ? await Promise.all([
      readWorkflowList<ProjectListItem, "projects">("/api/projects", "projects"),
      readWorkflow<PeopleOptions>("/api/people"),
    ])
    : [null, null];
  const projectNames = new Map(projects?.map(({ id, name }) => [id, name]));
  const staffNames = new Map(people?.staff.map(({ id, name }) => [id, name]));

  return (
    <WorkflowPage title="Escalation inbox" description="Review disagreements or blockers and record how they were resolved.">
      {([
        { id: "open", title: "Open", items: open, empty: "No open escalations." },
        { id: "resolved", title: "Resolved", items: resolved, empty: "No resolved escalations." },
      ] as const).map(({ id, title, items, empty }) => (
        <section key={id} aria-labelledby={`escalations-${id}`} className="space-y-3">
          <h2 id={`escalations-${id}`} className="text-lg font-semibold">{title}</h2>
          {items?.length ? (
            <ul className="space-y-3">
              {items.map((item) => (
                <li key={item.id} className={`${panelClass} space-y-3 [overflow-wrap:anywhere]`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold">
                      <Link className={linkClass} href={`/projects/${encodeURIComponent(item.projectId)}`}>
                        {projectNames.get(item.projectId) ?? "Open project"}
                      </Link>
                    </h3>
                    <Tag>{item.againstRole === "ops" ? "Operations" : "Partnerships"}</Tag>
                  </div>
                  <p className="text-sm">{staffNames.has(item.raisedById) && `Raised by ${staffNames.get(item.raisedById)} · `}{formatDate(item.createdAt)}</p>
                  {item.linkedRecord && (
                    <p className="text-sm">Related record · {item.linkedRecord.type.replaceAll("_", " ").toLowerCase()} ({item.linkedRecord.id})</p>
                  )}
                  <p className="whitespace-pre-wrap">{item.reason}</p>
                  {item.status === "OPEN" ? <ResolveEscalationForm id={item.id} /> : (
                    <div className="space-y-1 border-t border-[#003C7A]/25 pt-3">
                      <p className="font-semibold">Resolution</p>
                      <p className="whitespace-pre-wrap">{item.resolution}</p>
                      {item.resolvedAt && (
                        <p className="text-sm">
                          Resolved {formatDate(item.resolvedAt)}{item.resolvedById && staffNames.has(item.resolvedById) && ` by ${staffNames.get(item.resolvedById)}`}
                        </p>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : <WorkflowEmpty>{empty}</WorkflowEmpty>}
        </section>
      ))}
    </WorkflowPage>
  );
}
