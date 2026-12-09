"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Plus } from "lucide-react";
import type { ProjectListItem } from "@nirman/shared";
import { Field } from "@/components/projects/form-parts";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { REQUEST_KINDS, type ChangeRequestDto, type CreateChangeRequestInput, type RequestKind } from "@/lib/api-types/requests";
import { EMPTY_FORM_STATE, toFormState } from "@/lib/form-state";
import { readRequestForm, REQUEST_KIND_LABELS } from "./request-form-data";

export function RequestForm({
  projects,
  onCreated,
}: {
  projects: ProjectListItem[];
  onCreated: (request: ChangeRequestDto) => void;
}) {
  const [kind, setKind] = useState<RequestKind | "">("");
  const [state, setState] = useState(EMPTY_FORM_STATE);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const result = readRequestForm(new FormData(form));
    if (!result.success) {
      setState({
        ok: false,
        message: "Please check the highlighted fields.",
        fieldErrors: Object.fromEntries(result.error.issues.map((issue) => [issue.path.join("."), issue.message])),
      });
      return;
    }

    const body: CreateChangeRequestInput = result.data;
    setState(EMPTY_FORM_STATE);
    startTransition(async () => {
      try {
        const created = await apiPost<ChangeRequestDto>("/api/requests", body);
        onCreated(created);
        form.reset();
        setKind("");
        toast.success("Request sent to Admin.");
      } catch (error) {
        setState(error instanceof ApiRequestError && error.code !== "internal_error"
          ? toFormState(error)
          : { ...EMPTY_FORM_STATE, message: "Could not send the request. Please try again." });
      }
    });
  }

  const fields = { idPrefix: "new-request", state };

  return (
    <Card className="border-border shadow-none">
      <CardHeader>
        <CardTitle>New request</CardTitle>
      </CardHeader>
      <CardContent>
        {projects.length === 0 ? (
          <p className="text-sm text-muted-foreground">Join a project to send a request.</p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <fieldset disabled={pending} className="min-w-0 space-y-4">
              <legend className="sr-only">Request details</legend>
              <Field {...fields} name="projectId" label="Project">
                {(props) => (
                  <NativeSelect {...props} required defaultValue="">
                    <option value="" disabled>Choose a project</option>
                    {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
                  </NativeSelect>
                )}
              </Field>
              <Field {...fields} name="kind" label="Request type">
                {(props) => (
                  <NativeSelect {...props} required value={kind} onChange={(event) => setKind(event.target.value as RequestKind)}>
                    <option value="" disabled>Choose a request type</option>
                    {REQUEST_KINDS.map((option) => <option key={option} value={option}>{REQUEST_KIND_LABELS[option]}</option>)}
                  </NativeSelect>
                )}
              </Field>
              {kind === "EXTRA_FUNDS" ? (
                <Field {...fields} name="amount" label="Amount requested" hint="Enter the amount without commas or a currency symbol.">
                  {(props) => <Input {...props} inputMode="decimal" required />}
                </Field>
              ) : null}
              <Field {...fields} name="neededBy" label="Needed by (optional)">
                {(props) => <Input {...props} type="date" />}
              </Field>
              <Field {...fields} name="reason" label="Reason">
                {(props) => <Textarea {...props} required rows={4} />}
              </Field>
            </fieldset>
            {state.message ? <Alert variant="error" role="alert">{state.message}</Alert> : null}
            <Button type="submit" loading={pending} className="w-full bg-primary hover:bg-primary-hover">
              {pending ? null : <Plus aria-hidden="true" />}
              {pending ? "Sending…" : "Send request"}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
