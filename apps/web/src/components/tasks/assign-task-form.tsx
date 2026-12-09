"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";
import { Plus } from "lucide-react";
import type { ActivityRow, ProjectDetail, ProjectListItem, ProjectMemberDto } from "@nirman/shared";
import { Field } from "@/components/projects/form-parts";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { apiGet, apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { TASK_PRIORITIES, type CreateTaskInput, type TaskDto } from "@/lib/api-types/tasks";
import { EMPTY_FORM_STATE, toFormState } from "@/lib/form-state";
import { PRIORITY_LABELS, readTaskForm } from "./task-form-data";

interface AssignmentOptions {
  members: ProjectMemberDto[];
  milestones: ProjectDetail["milestones"];
  activities: ActivityRow[];
}

async function getAssignmentOptions(projectId: string, assigneeRole: "ops" | "field"): Promise<AssignmentOptions> {
  const path = `/api/projects/${encodeURIComponent(projectId)}`;
  const [{ members }, { project }, { activities }] = await Promise.all([
    apiGet<{ members: ProjectMemberDto[] }>(`${path}/members`),
    apiGet<{ project: ProjectDetail }>(path),
    apiGet<{ activities: ActivityRow[] }>(`${path}/activities`),
  ]);
  return {
    members: members.filter((member) => member.orgRole === assigneeRole && !member.disabledAt),
    milestones: project.milestones,
    activities: activities.filter((activity) => !activity.archivedAt),
  };
}

type OptionsResult = { projectId: string } & ({ options: AssignmentOptions } | { error: string });

export function AssignTaskForm({
  assigneeRole,
  projects,
  onCreated,
}: {
  assigneeRole: "ops" | "field";
  projects: ProjectListItem[];
  onCreated: (task: TaskDto) => void;
}) {
  const [projectId, setProjectId] = useState("");
  const [milestoneId, setMilestoneId] = useState("");
  const [loaded, setLoaded] = useState<OptionsResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState(EMPTY_FORM_STATE);
  const [pending, startTransition] = useTransition();
  const result = loaded?.projectId === projectId ? loaded : null;
  const options = result && "options" in result ? result.options : null;
  const activities = options?.activities.filter((activity) => !milestoneId || activity.milestoneId === milestoneId) ?? [];
  const roleLabel = assigneeRole === "ops" ? "Operations" : "field";

  useEffect(() => {
    if (!projectId) return;
    let current = true;
    getAssignmentOptions(projectId, assigneeRole).then(
      (options) => { if (current) setLoaded({ projectId, options }); },
      (error: unknown) => {
        if (!current) return;
        setLoaded({
          projectId,
          error: error instanceof ApiRequestError && error.status === 403
            ? "You don’t have access to this project."
            : "Could not load project members, milestones and activities.",
        });
      },
    );
    return () => { current = false; };
  }, [projectId, assigneeRole, attempt]);

  function selectProject(value: string) {
    setProjectId(value);
    setMilestoneId("");
    setLoaded(null);
    setState(EMPTY_FORM_STATE);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !options?.members.length) return;
    const form = event.currentTarget;
    const input = readTaskForm(new FormData(form));
    if (!input.success) {
      setState({
        ok: false,
        message: "Please check the highlighted fields.",
        fieldErrors: Object.fromEntries(input.error.issues.map((issue) => [issue.path.join("."), issue.message])),
      });
      return;
    }

    const body: CreateTaskInput = input.data;
    setState(EMPTY_FORM_STATE);
    startTransition(async () => {
      try {
        const task = await apiPost<TaskDto>("/api/tasks", body);
        onCreated(task);
        form.reset();
        selectProject("");
        toast.success("Task assigned.");
      } catch (error) {
        setState(error instanceof ApiRequestError && error.code !== "internal_error"
          ? toFormState(error)
          : { ...EMPTY_FORM_STATE, message: "Could not assign the task. Please try again." });
      }
    });
  }

  const fields = { idPrefix: "assign-task", state };

  return (
    <Card className="border-border shadow-none">
      <CardHeader>
        <CardTitle>Assign task</CardTitle>
      </CardHeader>
      <CardContent>
        {projects.length === 0 ? (
          <p className="text-sm text-muted-foreground">Join a project to assign tasks.</p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <fieldset disabled={pending} className="min-w-0 space-y-4">
              <legend className="sr-only">Task details</legend>
              <Field {...fields} name="projectId" label="Project">
                {(props) => (
                  <NativeSelect {...props} required value={projectId} onChange={(event) => selectProject(event.target.value)}>
                    <option key="placeholder" value="" disabled>Choose a project</option>
                    {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
                  </NativeSelect>
                )}
              </Field>
              {projectId && !result ? <p role="status" className="text-sm text-muted-foreground">Loading project options…</p> : null}
              {result && "error" in result ? (
                <Alert variant="error" role="alert">
                  {result.error}
                  <Button type="button" variant="link" className="ml-2" onClick={() => { setLoaded(null); setAttempt((value) => value + 1); }}>
                    Try again
                  </Button>
                </Alert>
              ) : null}
              {options?.members.length === 0 ? (
                <Alert variant="info" title={`No active ${roleLabel} members on this project`}>
                  Choose another project to assign a task.
                </Alert>
              ) : null}
              <Field {...fields} name="assigneeId" label="Assign to">
                {(props) => (
                  <NativeSelect {...props} key={projectId} required disabled={!options?.members.length} defaultValue="">
                    <option key="placeholder" value="" disabled>Choose a {roleLabel} team member</option>
                    {options?.members.map((member) => (
                      <option key={member.userId} value={member.userId}>
                        {member.name}{member.siteName ? ` · ${member.siteName}` : ""}
                      </option>
                    ))}
                  </NativeSelect>
                )}
              </Field>
              <Field {...fields} name="title" label="Task title">
                {(props) => <Input {...props} required />}
              </Field>
              <Field {...fields} name="description" label="Description (optional)">
                {(props) => <Textarea {...props} rows={3} />}
              </Field>
              <Field {...fields} name="dueDate" label="Due date">
                {(props) => <Input {...props} type="date" required />}
              </Field>
              <Field {...fields} name="priority" label="Priority">
                {(props) => (
                  <NativeSelect {...props} defaultValue="NORMAL">
                    {TASK_PRIORITIES.map((priority) => <option key={priority} value={priority}>{PRIORITY_LABELS[priority]}</option>)}
                  </NativeSelect>
                )}
              </Field>
              <Field {...fields} name="milestoneId" label="Milestone (optional)">
                {(props) => (
                  <NativeSelect {...props} disabled={!options?.milestones.length} value={milestoneId} onChange={(event) => setMilestoneId(event.target.value)}>
                    <option key="none" value="">No milestone</option>
                    {options?.milestones.map((milestone) => <option key={milestone.id} value={milestone.id}>{milestone.title}</option>)}
                  </NativeSelect>
                )}
              </Field>
              <Field {...fields} name="activityId" label="Activity (optional)">
                {(props) => (
                  <NativeSelect {...props} key={`${projectId}/${milestoneId}`} disabled={activities.length === 0} defaultValue="">
                    <option key="none" value="">No activity</option>
                    {activities.map((activity) => (
                      <option key={activity.id} value={activity.id}>
                        {activity.title}{activity.siteName ? ` · ${activity.siteName}` : ""}
                      </option>
                    ))}
                  </NativeSelect>
                )}
              </Field>
            </fieldset>
            {state.message ? <Alert variant="error" role="alert">{state.message}</Alert> : null}
            <Button type="submit" loading={pending} disabled={!options?.members.length} className="w-full bg-primary hover:bg-primary-hover">
              {pending ? null : <Plus aria-hidden="true" />}
              {pending ? "Assigning…" : "Assign task"}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
