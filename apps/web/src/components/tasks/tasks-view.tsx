"use client";

import { useId, useOptimistic, useState } from "react";
import Link from "next/link";
import { Circle, CircleAlert, CircleCheck, CircleDot, ClipboardList, Upload } from "lucide-react";
import { formatDate, type ProjectListItem } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SplitLayout } from "@/components/ui/split-layout";
import type { TaskDto, TaskStatus } from "@/lib/api-types/tasks";
import { AssignTaskForm } from "./assign-task-form";
import { PRIORITY_LABELS, STATUS_LABELS } from "./task-form-data";
import { TaskStatusForm } from "./task-status-form";

const NO_PENDING_STATUS: Readonly<Record<string, TaskStatus>> = {};

const STATUS_BADGES = {
  TODO: { variant: "secondary", Icon: Circle },
  IN_PROGRESS: { variant: "info", Icon: CircleDot },
  BLOCKED: { variant: "danger", Icon: CircleAlert },
  DONE: { variant: "success", Icon: CircleCheck },
} as const;

function TaskList({
  title,
  tasks,
  onUpdated,
}: {
  title: string;
  tasks: TaskDto[];
  onUpdated?: (task: TaskDto) => void;
}) {
  const headingId = useId();
  const [pendingStatus, showDone] = useOptimistic(
    NO_PENDING_STATUS,
    (statuses, taskId: string): Readonly<Record<string, TaskStatus>> => ({ ...statuses, [taskId]: "DONE" }),
  );

  return (
    <Card role="region" aria-labelledby={headingId} className="border-stone-300 shadow-none">
      <CardHeader>
        <CardTitle id={headingId}>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {tasks.length === 0 ? (
          <EmptyState icon={ClipboardList} title={onUpdated ? "No tasks assigned to you" : "No tasks assigned yet"} />
        ) : (
          <ul data-stagger className="divide-y divide-stone-200">
            {tasks.map((task) => {
              const status = pendingStatus[task.id] ?? task.status;
              const { Icon, variant } = STATUS_BADGES[status];
              return (
                <li key={task.id} className="space-y-3 break-words py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold">{task.title}</h3>
                      <Link href={`/projects/${encodeURIComponent(task.projectId)}`} className="text-sm text-emerald-900 underline-offset-4 hover:underline">
                        {task.projectName}
                      </Link>
                    </div>
                    <Badge variant={variant}><Icon aria-hidden="true" />{STATUS_LABELS[status]}</Badge>
                  </div>
                  {task.description ? <p className="whitespace-pre-wrap text-sm text-slate-700">{task.description}</p> : null}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
                    <span>{onUpdated ? "From" : "Assignee"} {onUpdated ? task.createdBy.name : task.assignee.name}</span>
                    <span>Due <time dateTime={task.dueDate}>{formatDate(task.dueDate)}</time></span>
                    <Badge variant={task.priority === "HIGH" ? "warning" : "secondary"}>{PRIORITY_LABELS[task.priority]} priority</Badge>
                  </div>
                  {onUpdated ? (
                    <div className="space-y-2">
                      <TaskStatusForm task={task} onUpdated={onUpdated} onMarkingDone={() => showDone(task.id)} />
                      <Link
                        href={`/progress?taskId=${encodeURIComponent(task.id)}`}
                        className={buttonVariants({ variant: "outline", size: "sm" })}
                      >
                        <Upload aria-hidden="true" /> Upload progress<span className="sr-only"> for {task.title}</span>
                      </Link>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function TasksView({
  role,
  projects,
  assigned,
  created,
}: {
  role: "partnership" | "ops";
  projects: ProjectListItem[];
  assigned: TaskDto[];
  created: TaskDto[];
}) {
  const [newTasks, setNewTasks] = useState<TaskDto[]>([]);
  const [updatedTasks, setUpdatedTasks] = useState<Record<string, TaskDto>>({});
  const ops = role === "ops";

  return (
    <SplitLayout
      jumpLabel={projects.length ? "Assign task" : undefined}
      aside={<AssignTaskForm
        assigneeRole={ops ? "field" : "ops"}
        projects={projects}
        onCreated={(task) => setNewTasks((current) => [task, ...current])}
      />}
    >
      {ops ? (
        <TaskList
          title="Assigned to me"
          tasks={assigned.map((task) => updatedTasks[task.id] ?? task)}
          onUpdated={(task) => setUpdatedTasks((current) => ({ ...current, [task.id]: task }))}
        />
      ) : null}
      <TaskList
        title={ops ? "Assigned to field" : "Assigned to Operations"}
        tasks={[...newTasks.filter(({ id }) => !created.some((task) => task.id === id)), ...created]}
      />
    </SplitLayout>
  );
}
