"use client";

import { NavigationLink } from "@/components/feedback/navigation-link";
import { Camera, ChevronRight, ClipboardCheck, MapPin } from "lucide-react";
import { FIELD_OUTCOME_LABELS } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { getBlockers, getToday, getUpdates, useFieldResource } from "./field-data";
import { CorrectionCard, needsCorrection } from "./field-updates";
import { FieldCard, FieldData, FieldEmpty, FieldHeading, FieldLink, fieldDate, fieldMuted } from "./field-ui";
import { getAssignedTasks, type TaskDto, type TaskStatus } from "./tasks-api";

export const taskLabels: Record<TaskStatus, string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  BLOCKED: "Blocked",
  DONE: "Done",
};

const taskTone = { TODO: "secondary", IN_PROGRESS: "info", BLOCKED: "danger", DONE: "success" } as const;

export function TaskBadge({ status }: { status: TaskStatus }) {
  return <Badge variant={taskTone[status]}>{taskLabels[status]}</Badge>;
}

function taskDue(task: TaskDto, today: string | undefined) {
  if (!today || task.status === "DONE") return null;
  const dueDate = task.dueDate.slice(0, 10);
  if (dueDate < today) return "Overdue";
  return dueDate === today ? "Today" : null;
}

function TaskRows({ tasks, today, showStatus = false }: { tasks: TaskDto[]; today?: string; showStatus?: boolean }) {
  if (!tasks.length) return <FieldEmpty title="No tasks assigned">Tasks from Operations will appear here.</FieldEmpty>;

  const ordered = [...tasks].sort((a, b) =>
    Number(a.status === "DONE") - Number(b.status === "DONE") || a.dueDate.localeCompare(b.dueDate)
  );
  return (
    <FieldCard className="overflow-hidden p-0">
      <ul data-stagger className="divide-y divide-[#d5d3c9]">
        {ordered.map((task) => {
          const due = taskDue(task, today);
          return (
            <li key={task.id}>
              <NavigationLink href={`/field/tasks/${encodeURIComponent(task.id)}`} className="flex min-h-14 items-center gap-2 p-3.5 outline-offset-[-3px] hover:bg-[#f4f3ee]">
                <span className="min-w-0 flex-1 space-y-1 [overflow-wrap:anywhere]">
                  <span className="block text-sm font-semibold">{task.title}</span>
                  <span className={cn("block text-[13px]", fieldMuted)}>
                    {task.projectName} · {fieldDate(task.dueDate)}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  {due ? <Badge variant={due === "Overdue" ? "danger" : "warning"}>{due}</Badge> : null}
                  {showStatus ? <TaskBadge status={task.status} /> : null}
                </span>
                <ChevronRight className="size-4 shrink-0 text-[#4a524d]" aria-hidden="true" />
              </NavigationLink>
            </li>
          );
        })}
      </ul>
    </FieldCard>
  );
}

function Count({ label, value, className }: { label: string; value: number | string; className?: string }) {
  return (
    <FieldCard className="rounded-lg p-2.5">
      <dt className={cn("text-xs font-medium", fieldMuted)}>{label}</dt>
      <dd className={cn("text-xl font-semibold tabular-nums", className)}>{value}</dd>
    </FieldCard>
  );
}

export function FieldHome({ name }: { name: string }) {
  const site = useFieldResource(getToday);
  const tasks = useFieldResource(getAssignedTasks);
  const updates = useFieldResource(getUpdates);
  const blockers = useFieldResource(getBlockers);
  const today = site.result.state === "ready" ? site.result.data.today : undefined;
  const assigned = tasks.result.state === "ready" ? tasks.result.data.items : null;
  const dueToday = assigned && today ? assigned.filter((task) => taskDue(task, today) === "Today").length : null;
  const overdue = assigned && today ? assigned.filter((task) => taskDue(task, today) === "Overdue").length : null;
  const correctionCount = updates.result.state === "ready" ? updates.result.data.updates.filter(needsCorrection).length : null;
  const openBlockers = blockers.result.state === "ready" ? blockers.result.data.blockers.filter((item) => !item.resolved).length : null;
  const summary = [
    dueToday === null ? null : `${dueToday} ${dueToday === 1 ? "task" : "tasks"} due today`,
    correctionCount === null ? null : `${correctionCount} ${correctionCount === 1 ? "correction" : "corrections"} needed`,
  ].filter(Boolean).join(" · ");

  return (
    <>
      <FieldHeading title={`Hi ${name.trim().split(/\s+/)[0] || "there"}`} subtitle={summary} />
      <div className="grid grid-cols-2 gap-2.5">
        <FieldLink href="/field/submit"><ClipboardCheck aria-hidden="true" /> Submit progress</FieldLink>
        <FieldLink href="/field/submit#field-photos" variant="outline"><Camera aria-hidden="true" /> Upload photo</FieldLink>
      </div>

      <dl aria-label="Work summary" className="grid grid-cols-3 gap-2">
        <Count label="Due today" value={dueToday ?? "—"} className="text-[#003629]" />
        <Count label="Overdue" value={overdue ?? "—"} className="text-[#b91c1c]" />
        <Count label="Blockers" value={openBlockers ?? "—"} className="text-[#92400e]" />
      </dl>

      <FieldData resource={updates}>
        {({ updates }) => {
          const corrections = updates.filter(needsCorrection);
          return corrections[0] ? (
            <section aria-label="Corrections needed" className="space-y-2">
              <CorrectionCard update={corrections[0]} />
              {corrections.length > 1 ? <FieldLink href="/field/alerts" variant="outline">All corrections</FieldLink> : null}
            </section>
          ) : null;
        }}
      </FieldData>

      <section aria-labelledby="field-up-next" className="space-y-2">
        <h2 id="field-up-next" className="text-base font-semibold">Upcoming work</h2>
        <FieldData resource={tasks}>
          {({ items }) => {
            const open = items.filter((task) => task.status !== "DONE");
            return open.length ? <TaskRows tasks={[...open].sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 3)} today={today} />
              : <FieldEmpty title="No open tasks">Check Tasks for your full list.</FieldEmpty>;
          }}
        </FieldData>
      </section>

      <FieldData resource={site}>
        {(data) => (
          <FieldCard className="space-y-2">
            <div className="flex min-w-0 items-center gap-2 text-sm font-semibold [overflow-wrap:anywhere]">
              <MapPin className="size-4 shrink-0 text-[#126967]" aria-hidden="true" /> {data.site.name}
            </div>
            <p className={cn("text-[13px] [overflow-wrap:anywhere]", fieldMuted)}>{data.project.name}</p>
            {data.due ? (
              <NavigationLink className="flex min-h-11 items-center rounded text-sm font-medium text-[#126967] underline" href="/field/submit">
                {data.due.label} update due
              </NavigationLink>
            ) : null}
          </FieldCard>
        )}
      </FieldData>
    </>
  );
}

export function FieldTasks() {
  const tasks = useFieldResource(getAssignedTasks);
  const site = useFieldResource(getToday);
  const today = site.result.state === "ready" ? site.result.data.today : undefined;

  return (
    <>
      <FieldHeading title="Tasks" subtitle="Assigned by Operations" />
      <FieldData resource={tasks}>{({ items }) => <TaskRows tasks={items} today={today} showStatus />}</FieldData>
      <section aria-labelledby="field-site-activities" className="space-y-2">
        <h2 id="field-site-activities" className="text-base font-semibold">Site activities</h2>
        <FieldData resource={site}>
          {({ activities, site }) => activities.length ? (
            <FieldCard className="p-0">
              <ul data-stagger className="divide-y divide-[#d5d3c9]">
                {activities.map((activity) => (
                  <li key={activity.id}>
                    <NavigationLink className="flex min-h-14 items-center justify-between gap-2 p-3.5 text-sm outline-offset-[-3px] hover:bg-[#f4f3ee]" href={`/field/activities/${encodeURIComponent(activity.id)}`}>
                      <span className="min-w-0 [overflow-wrap:anywhere]">
                        <span className="block font-semibold">{activity.title}</span>
                        <span className={fieldMuted}>{site.name}</span>
                      </span>
                      <Badge className="shrink-0" variant={activity.outcome === "done" ? "success" : "secondary"}>
                        {activity.outcome ? FIELD_OUTCOME_LABELS[activity.outcome] : "No update"}
                      </Badge>
                    </NavigationLink>
                  </li>
                ))}
              </ul>
            </FieldCard>
          ) : <FieldEmpty title="No site activities" />}
        </FieldData>
      </section>
    </>
  );
}
