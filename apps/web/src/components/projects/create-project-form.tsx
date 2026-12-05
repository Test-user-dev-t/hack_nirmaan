"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  type FormEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { EMPTY_FORM_STATE } from "@/lib/form-state";
import { createProjectAction } from "@/lib/project-actions";
import { Field } from "./form-parts";

interface CreateProjectFormProps {
  grants: { id: string; label: string }[];
  users: { id: string; name: string; email: string; role: string }[];
  currentUserId: string;
  creatorAlwaysMember: boolean;
}

function SectionRow({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="grid gap-6 py-6 first:pt-0 last:pb-0 lg:grid-cols-3">
      <div className="space-y-1">
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        <p className="text-sm text-slate-500">{description}</p>
      </div>
      <div className="space-y-4 lg:col-span-2">{children}</div>
    </section>
  );
}

export function CreateProjectForm({
  grants,
  users,
  currentUserId,
  creatorAlwaysMember,
}: CreateProjectFormProps) {
  const id = "project";
  const [state, formAction, pending] = useActionState(createProjectAction, EMPTY_FORM_STATE);
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const leaving = Boolean(state.redirectTo);

  useEffect(() => {
    if (state.redirectTo) {
      router.push(state.redirectTo);
      router.refresh();
      return;
    }
    if (state.ok) {
      formRef.current?.reset();
      router.refresh();
      return;
    }
    formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
  }, [state, router]);

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <Card>
      <form ref={formRef} action={formAction} onSubmit={handleSubmit} noValidate>
        <CardContent className="divide-y divide-slate-200 pt-6">
          <SectionRow title="Basics" description="Code, display name, and a short summary for the team.">
            <Field idPrefix={id} name="code" label="Project code" state={state} hint="For example NIR-2026-02">
              {(props) => <Input {...props} required maxLength={32} />}
            </Field>
            <Field idPrefix={id} name="name" label="Project name" state={state}>
              {(props) => <Input {...props} required maxLength={200} />}
            </Field>
            <Field idPrefix={id} name="description" label="Description (optional)" state={state}>
              {(props) => <Textarea {...props} maxLength={2000} />}
            </Field>
          </SectionRow>

          <SectionRow title="Dates" description="Planned start and end dates for this project.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field idPrefix={id} name="startDate" label="Start date" state={state}>
                {(props) => <Input {...props} type="date" required />}
              </Field>
              <Field idPrefix={id} name="endDate" label="End date" state={state}>
                {(props) => <Input {...props} type="date" required />}
              </Field>
            </div>
          </SectionRow>

          <SectionRow title="Funding" description="Choose the donor grant and sanctioned allocation.">
            <Field idPrefix={id} name="grantId" label="Partner and grant" state={state}>
              {(props) => (
                <NativeSelect {...props} required defaultValue="">
                  <option value="" disabled>
                    Choose a partner grant
                  </option>
                  {grants.map((grant) => (
                    <option key={grant.id} value={grant.id}>
                      {grant.label}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
            <Field idPrefix={id} name="fundingAmount" label="Sanctioned amount from this grant" state={state}>
              {(props) => <Input {...props} required inputMode="decimal" />}
            </Field>
          </SectionRow>

          <SectionRow title="Team" description="Only listed members can open or update this project.">
            <fieldset className="space-y-3">
              <legend className="text-sm font-medium text-slate-800">Members</legend>
              {creatorAlwaysMember ? (
                <p className="text-xs text-slate-500">You are always added to projects you create.</p>
              ) : null}
              <div className="grid gap-2.5 sm:grid-cols-2">
                {users.map((user) => {
                  const locked = creatorAlwaysMember && user.id === currentUserId;
                  return (
                    <label
                      key={user.id}
                      className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-white p-3 text-sm transition-colors hover:bg-slate-50 has-[:checked]:border-indigo-300 has-[:checked]:bg-indigo-50/40"
                    >
                      <input
                        type="checkbox"
                        name="memberIds"
                        value={user.id}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-indigo-600"
                        defaultChecked={locked}
                        disabled={locked}
                      />
                      <span className="min-w-0 break-words">
                        <span className="block font-medium text-slate-900">{user.name}</span>
                        <span className="block text-xs text-slate-500">
                          {user.role} · {user.email}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
              {state.fieldErrors.memberIds ? (
                <p className="text-xs font-medium text-red-700">{state.fieldErrors.memberIds}</p>
              ) : null}
            </fieldset>
          </SectionRow>

          {state.message ? (
            <div className="pt-4">
              <p
                role={state.ok ? "status" : "alert"}
                className={
                  state.ok
                    ? "rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm text-indigo-900"
                    : "rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                }
              >
                {state.message}
              </p>
            </div>
          ) : null}
        </CardContent>
        <CardFooter>
          <Button type="submit" disabled={pending || leaving}>
            {pending || leaving ? "Saving..." : "Create project"}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
