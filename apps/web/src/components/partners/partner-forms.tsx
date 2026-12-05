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
import type { GrantSummary, PartnerListItem } from "@nirman/shared";
import { Field, type FormAction } from "@/components/projects/form-parts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { EMPTY_FORM_STATE, type FormState } from "@/lib/form-state";
import {
  createGrantAction,
  createPartnerAction,
  setFundingAction,
  updateGrantAction,
  updatePartnerAction,
} from "@/lib/partner-actions";

type PartnerValues = Pick<PartnerListItem, "name" | "contactName" | "contactEmail">;

function CardActionForm({
  id,
  title,
  description,
  action,
  submitLabel,
  children,
}: {
  id?: string;
  title: string;
  description?: string;
  action: FormAction;
  submitLabel: string;
  children: (state: FormState) => ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, EMPTY_FORM_STATE);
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
    <Card id={id}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <form ref={formRef} action={formAction} onSubmit={handleSubmit} noValidate>
        <CardContent className="space-y-4">
          {children(state)}
          {state.message ? (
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
          ) : null}
        </CardContent>
        <CardFooter>
          <Button type="submit" disabled={pending || leaving}>
            {pending || leaving ? "Saving..." : submitLabel}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}

export function PartnerForm({
  partnerId,
  values,
  cardId,
  title,
  description,
}: {
  partnerId?: string;
  values?: PartnerValues;
  cardId?: string;
  title?: string;
  description?: string;
}) {
  const action = partnerId ? updatePartnerAction.bind(null, partnerId) : createPartnerAction;
  return (
    <CardActionForm
      id={cardId}
      title={title ?? (partnerId ? "Partner details" : "Add a partner")}
      description={description}
      action={action}
      submitLabel={partnerId ? "Save partner" : "Add partner"}
    >
      {(state) => (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field idPrefix="partner" name="name" label="Partner name" state={state}>
              {(props) => <Input {...props} required maxLength={200} defaultValue={values?.name} />}
            </Field>
          </div>
          <Field idPrefix="partner" name="contactName" label="Contact person (optional)" state={state}>
            {(props) => <Input {...props} maxLength={200} defaultValue={values?.contactName ?? ""} />}
          </Field>
          <Field idPrefix="partner" name="contactEmail" label="Contact email (optional)" state={state}>
            {(props) => <Input {...props} type="email" maxLength={254} defaultValue={values?.contactEmail ?? ""} />}
          </Field>
        </div>
      )}
    </CardActionForm>
  );
}

export function GrantForm({
  partnerId,
  grant,
  cardId,
  title,
  description,
}: {
  partnerId?: string;
  grant?: GrantSummary;
  cardId?: string;
  title?: string;
  description?: string;
}) {
  const action = grant ? updateGrantAction.bind(null, grant.id) : createGrantAction.bind(null, partnerId ?? "");
  return (
    <CardActionForm
      id={cardId}
      title={title ?? (grant ? "Grant details" : "Add a grant")}
      description={description}
      action={action}
      submitLabel={grant ? "Save grant" : "Add grant"}
    >
      {(state) => (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field idPrefix="grant" name="title" label="Grant title" state={state}>
            {(props) => <Input {...props} required maxLength={200} defaultValue={grant?.title} />}
          </Field>
          <Field idPrefix="grant" name="agreementRef" label="Agreement reference (optional)" state={state}>
            {(props) => <Input {...props} maxLength={100} defaultValue={grant?.agreementRef ?? ""} />}
          </Field>
          <Field idPrefix="grant" name="totalAmount" label="Grant amount" hint="Numbers only, for example 2500000.00" state={state}>
            {(props) => <Input {...props} required inputMode="decimal" defaultValue={grant?.totalAmount} />}
          </Field>
          <Field idPrefix="grant" name="currency" label="Currency" state={state}>
            {(props) => <Input {...props} required maxLength={3} defaultValue={grant?.currency ?? "INR"} />}
          </Field>
          <Field idPrefix="grant" name="startDate" label="Start date" state={state}>
            {(props) => <Input {...props} type="date" required defaultValue={grant?.startDate} />}
          </Field>
          <Field idPrefix="grant" name="endDate" label="End date (optional)" state={state}>
            {(props) => <Input {...props} type="date" defaultValue={grant?.endDate ?? ""} />}
          </Field>
        </div>
      )}
    </CardActionForm>
  );
}

export function FundingForm({
  grantId,
  projects,
  cardId,
  title = "Link a project or change its amount",
  description,
}: {
  grantId: string;
  projects: { id: string; label: string }[];
  cardId?: string;
  title?: string;
  description?: string;
}) {
  return (
    <CardActionForm
      id={cardId}
      title={title}
      description={description}
      action={setFundingAction.bind(null, grantId)}
      submitLabel="Save allocation"
    >
      {(state) => (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field idPrefix="funding" name="projectId" label="Project" state={state}>
            {(props) => (
              <NativeSelect {...props} defaultValue="">
                <option value="" disabled>
                  Choose a project
                </option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.label}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
          <Field
            idPrefix="funding"
            name="amount"
            label="Allocated amount"
            hint="Linking a project again changes its amount."
            state={state}
          >
            {(props) => <Input {...props} required inputMode="decimal" />}
          </Field>
        </div>
      )}
    </CardActionForm>
  );
}
