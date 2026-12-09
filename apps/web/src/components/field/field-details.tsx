"use client";

import { useId, useOptimistic, useState, useTransition, type FormEvent } from "react";
import { Camera } from "lucide-react";
import { z } from "zod";
import { FIELD_OUTCOME_LABELS, type FieldActivity, type FieldToday } from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { getToday, getUpdates, useFieldResource, useOnline } from "./field-data";
import { TaskBadge, taskLabels } from "./field-tasks";
import { FieldCard, FieldData, FieldEmpty, FieldHeading, FieldLink, FieldLoading, fieldControl, fieldDate, fieldErrorMessage, fieldMuted, fieldPrimary } from "./field-ui";
import { RaiseBlocker } from "./raise-blocker";
import { getAssignedTasks, TASK_STATUSES, updateTaskStatus, type TaskDto, type TaskStatus } from "./tasks-api";

const taskStatusInput = z.object({
  status: z.enum(TASK_STATUSES),
  note: z.string().trim().optional(),
});

function ActivityComments({ activity }: { activity: FieldActivity }) {
  const history = useFieldResource(getUpdates);

  return (
    <section aria-label="Comments" className="space-y-2">
      <FieldCard className="space-y-3">
        <FieldData resource={history}>
          {({ updates }) => {
            const comments = updates.flatMap((update) => {
              const row = update.activities.find((row) => row.activityId === activity.id);
              if (!row) return [];
              return [
                ...(row.note ? [{ id: `${update.id}-note`, author: "Your activity note", text: row.note, date: update.submittedAt }] : []),
                ...(update.reviewerComment ? [{ id: `${update.id}-review`, author: `Review feedback · ${update.periodLabel}`, text: update.reviewerComment, date: null }] : []),
              ];
            });

            return (
              <>
                <h2 className="text-sm font-semibold">Comments ({comments.length})</h2>
                {comments.length ? (
                  <ul className="space-y-2">
                    {comments.map((comment) => (
                      <li key={comment.id} className="space-y-1 rounded-lg border border-[#d5d3c9] bg-[#faf9f6] p-3">
                        <p className="text-sm font-semibold">{comment.author}</p>
                        {comment.date ? <time dateTime={comment.date} className={cn("text-xs", fieldMuted)}>{fieldDate(comment.date)}</time> : null}
                        <p className={cn("text-sm whitespace-pre-wrap [overflow-wrap:anywhere]", fieldMuted)}>{comment.text}</p>
                      </li>
                    ))}
                  </ul>
                ) : <p className={cn("text-sm", fieldMuted)}>No activity notes or review feedback yet.</p>}
                <FieldLink href={`/field/submit?activity=${encodeURIComponent(activity.id)}#field-activity`} variant="outline">Add activity note</FieldLink>
              </>
            );
          }}
        </FieldData>
      </FieldCard>
      <RaiseBlocker activityId={activity.id} />
    </section>
  );
}

function ProgressLinks({ activityId }: { activityId?: string | null }) {
  const href = activityId ? `/field/submit?activity=${encodeURIComponent(activityId)}` : "/field/submit";
  return (
    <div className="grid grid-cols-2 gap-2">
      <FieldLink href={href}>Submit progress</FieldLink>
      <FieldLink href={`${href}#field-photos`} variant="outline"><Camera aria-hidden="true" /> Attach photo</FieldLink>
    </div>
  );
}

function TaskStatusForm({ task, onSaved, onMarkingDone }: {
  task: TaskDto;
  onSaved: (task: TaskDto) => void;
  onMarkingDone: () => void;
}) {
  const id = useId();
  const online = useOnline();
  const [selection, setSelection] = useState<TaskStatus>(task.status);
  const [note, setNote] = useState("");
  const [saving, startSaving] = useTransition();
  const [savingFrom, setSavingFrom] = useState<"submit" | "resume">("submit");
  const [message, setMessage] = useState<{ error: boolean; body: string } | null>(null);

  function save(status: TaskStatus, source: "submit" | "resume") {
    if (saving) return;
    setMessage(null);
    const parsed = taskStatusInput.safeParse({ status, note });
    if (!parsed.success) {
      setMessage({ error: true, body: "Choose a task status." });
      return;
    }
    setSavingFrom(source);
    startSaving(async () => {
      if (parsed.data.status === "DONE") onMarkingDone();
      try {
        const next = await updateTaskStatus(task.id, { status: parsed.data.status, note: parsed.data.note || undefined });
        onSaved(next);
        setSelection(next.status);
        setNote("");
        setMessage({ error: false, body: "Task updated." });
      } catch (error) {
        setMessage({ error: true, body: fieldErrorMessage(error, "Could not update the task. Check your connection and try again.") });
      }
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save(selection, "submit");
  }

  return (
    <FieldCard className="space-y-2">
      <h2 className="text-sm font-semibold">Update task</h2>
      <form method="post" onSubmit={submit} className="space-y-2">
        <Label htmlFor={`${id}-status`}>Status</Label>
        <NativeSelect id={`${id}-status`} className={fieldControl} value={selection} disabled={saving} onChange={(event) => {
          const result = z.enum(TASK_STATUSES).safeParse(event.target.value);
          if (result.success) setSelection(result.data);
        }}>
          {TASK_STATUSES.map((status) => <option key={status} value={status}>{taskLabels[status]}</option>)}
        </NativeSelect>
        <Label htmlFor={`${id}-note`}>Note for Operations (optional)</Label>
        <Textarea id={`${id}-note`} className={fieldControl} value={note} disabled={saving} onChange={(event) => setNote(event.target.value)} />
        {message ? <Alert role={message.error ? "alert" : "status"} variant={message.error ? "error" : "success"}>{message.body}</Alert> : null}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" className={fieldPrimary} loading={saving && savingFrom === "submit"} disabled={saving || online === false || (selection === task.status && !note.trim())}>Save status</Button>
          {task.status === "BLOCKED" ? (
            <Button type="button" variant="outline" className="min-h-11" loading={saving && savingFrom === "resume"} disabled={online === false || saving} onClick={() => save("IN_PROGRESS", "resume")}>
              Resume work
            </Button>
          ) : null}
        </div>
      </form>
    </FieldCard>
  );
}

function TaskDetail({ initial, site }: { initial: TaskDto; site?: FieldToday }) {
  const [task, setTask] = useState(initial);
  const [status, showStatus] = useOptimistic(task.status);
  const reportingSite = site?.project.id === task.projectId ? site : null;
  const activity = reportingSite?.activities.find((activity) => activity.id === task.activityId);

  return (
    <>
      <FieldHeading title="Task details" back={{ href: "/field/tasks", label: "Tasks" }} />
      <FieldCard className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="min-w-0 text-base font-semibold [overflow-wrap:anywhere]">{task.title}</h2>
          <TaskBadge status={status} />
        </div>
        <p className={cn("text-[13px] [overflow-wrap:anywhere]", fieldMuted)}>{task.projectName} · Due {fieldDate(task.dueDate)}</p>
        <p className={cn("text-[13px] [overflow-wrap:anywhere]", fieldMuted)}>Assigned by {task.createdBy.name}</p>
        {task.priority === "HIGH" ? <Badge variant="warning">High priority</Badge> : null}
        {task.description ? <p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{task.description}</p> : null}
        {reportingSite ? <ProgressLinks activityId={activity?.id} /> : null}
      </FieldCard>
      <TaskStatusForm task={task} onSaved={setTask} onMarkingDone={() => showStatus("DONE")} />
      {activity ? <ActivityComments activity={activity} /> : null}
    </>
  );
}

export function FieldTaskDetail({ id }: { id: string }) {
  const tasks = useFieldResource(getAssignedTasks);
  const site = useFieldResource(getToday);

  return (
    <FieldData resource={tasks} fallback={<FieldLoading label="Loading task details" />}>
      {({ items }) => {
        const task = items.find((item) => item.id === id);
        if (task) return (
          <>
            <TaskDetail key={task.id} initial={task} site={site.result.state === "ready" ? site.result.data : undefined} />
            <FieldData resource={site} fallback={null}>{() => null}</FieldData>
          </>
        );
        return (
          <>
            <FieldHeading title="Task details" back={{ href: "/field/tasks", label: "Tasks" }} />
            <FieldEmpty title="Task unavailable">This task is no longer on your assigned list.</FieldEmpty>
          </>
        );
      }}
    </FieldData>
  );
}

export function FieldActivityDetail({ id }: { id: string }) {
  const site = useFieldResource(getToday);

  return (
    <>
      <FieldHeading title="Activity details" back={{ href: "/field/tasks", label: "Tasks" }} />
      <FieldData resource={site}>
        {(data) => {
          const activity = data.activities.find((activity) => activity.id === id);
          if (!activity) return <FieldEmpty title="Activity unavailable">This activity is outside your site or is no longer active.</FieldEmpty>;
          return (
            <>
              <FieldCard className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h2 className="min-w-0 text-base font-semibold [overflow-wrap:anywhere]">{activity.title}</h2>
                  <Badge variant={activity.outcome === "done" ? "success" : "secondary"}>
                    {activity.outcome ? FIELD_OUTCOME_LABELS[activity.outcome] : "No update"}
                  </Badge>
                </div>
                <p className={cn("text-[13px] [overflow-wrap:anywhere]", fieldMuted)}>{data.project.name} · {data.site.name}</p>
                <ProgressLinks activityId={activity.id} />
              </FieldCard>
              <ActivityComments activity={activity} />
            </>
          );
        }}
      </FieldData>
    </>
  );
}
