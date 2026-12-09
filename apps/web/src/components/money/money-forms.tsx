"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { type GrantInstalments, type ExpenseRow, type ProjectMoney, type ReceiptRow } from "@nirman/shared";
import { ActionForm, Field } from "@/components/projects/form-parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { FormState } from "@/lib/form-state";
import { correctReceiptAction, expenseAction, receiptAction } from "@/lib/money-actions";

type Options = { id: string; label: string }[];

/* Lets a field layout read the state of the ActionForm it sits in. */
const StateContext = createContext<FormState | null>(null);
function ActionFormFields({ children }: { children: (state: FormState) => ReactNode }) {
  const state = useContext(StateContext);
  return state ? <>{children(state)}</> : null;
}
function StatefulForm({
  action,
  submitLabel,
  footer = "flush",
  children,
}: {
  action: Parameters<typeof ActionForm>[0]["action"];
  submitLabel: string;
  footer?: "flush" | "inline";
  children: ReactNode;
}) {
  return (
    <ActionForm action={action} submitLabel={submitLabel} footer={footer}>
      {(state) => <StateContext.Provider value={state}>{children}</StateContext.Provider>}
    </ActionForm>
  );
}

function Select({ props, options, placeholder, value }: { props: object; options: Options; placeholder: string; value?: string | null }) {
  return (
    <NativeSelect {...props} defaultValue={value ?? ""}>
      <option value="">{placeholder}</option>
      {options.map((option) => (
        <option key={option.id} value={option.id}>
          {option.label}
        </option>
      ))}
    </NativeSelect>
  );
}

function ReceiptFields({ grants, schedules, values, prefix }: { grants: Options; schedules: GrantInstalments[]; values?: ReceiptRow; prefix: string }) {
  const [grantId, setGrantId] = useState(values?.grantId ?? "");
  const form = useContext(StateContext);
  useEffect(() => {
    if (form?.ok) setGrantId(values?.grantId ?? "");
  }, [form, values?.grantId]);
  const instalments = schedules.find((schedule) => schedule.grantId === grantId)?.instalments.filter((row) => !row.cancelledAt);
  const existingLink = values?.grantId === grantId ? values?.instalmentId : null;
  return (
    <ActionFormFields>
      {(state) => (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field idPrefix={prefix} name="grantId" label="Grant" state={state}>
            {(props) => (
              <NativeSelect {...props} defaultValue={values?.grantId ?? ""} required onChange={(event) => setGrantId(event.target.value)}>
                <option value="">Choose a grant</option>
                {grants.map((grant) => <option key={grant.id} value={grant.id}>{grant.label}</option>)}
              </NativeSelect>
            )}
          </Field>
          {instalments?.length || existingLink ? (
            <Field idPrefix={prefix} name="instalmentId" label="Funding tranche (optional)" state={state}>
              {(props) => (
                <NativeSelect key={grantId} {...props} defaultValue={existingLink ?? ""}>
                  <option value="">Unscheduled receipt</option>
                  {existingLink && !instalments?.some((row) => row.id === existingLink) ? (
                    <option value={existingLink}>Keep original tranche</option>
                  ) : null}
                  {instalments?.map((row) => <option key={row.id} value={row.id}>{row.label}</option>)}
                </NativeSelect>
              )}
            </Field>
          ) : null}
          <Field idPrefix={prefix} name="amount" label="Amount received" state={state}>
            {(props) => <Input {...props} inputMode="decimal" defaultValue={values?.amount} />}
          </Field>
          <Field idPrefix={prefix} name="receivedOn" label="Date received" state={state}>
            {(props) => <Input {...props} type="date" defaultValue={values?.receivedOn} />}
          </Field>
          <Field idPrefix={prefix} name="reference" label="Bank reference (optional)" state={state}>
            {(props) => <Input {...props} maxLength={100} defaultValue={values?.reference ?? ""} />}
          </Field>
        </div>
      )}
    </ActionFormFields>
  );
}

export function ReceiptForm({ projectId, grants, schedules }: { projectId: string; grants: Options; schedules: GrantInstalments[] }) {
  return (
    <StatefulForm action={receiptAction.bind(null, projectId)} submitLabel="Record receipt">
      <ReceiptFields grants={grants} schedules={schedules} prefix="receipt" />
    </StatefulForm>
  );
}

function ExpenseFields({ milestones, categories, values, prefix, correcting }: { milestones: Options; categories: string[]; values?: ExpenseRow; prefix: string; correcting?: boolean }) {
  return (
    <ActionFormFields>
      {(state) => (
        <div className="space-y-4">
          {values ? <input type="hidden" name="supersedesId" value={values.id} /> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field idPrefix={prefix} name="category" label="Category" state={state}>
              {(props) => (
                <Select
                  props={props}
                  options={categories.map((c) => ({ id: c, label: c }))}
                  placeholder="Choose a category"
                  value={values && categories.includes(values.category) ? values.category : ""}
                />
              )}
            </Field>
            <Field idPrefix={prefix} name="amount" label="Amount spent" hint={correcting ? "Enter 0 to cancel this entry." : undefined} state={state}>
              {(props) => <Input {...props} inputMode="decimal" defaultValue={values?.amount} />}
            </Field>
            <Field idPrefix={prefix} name="spentOn" label="Date spent" state={state}>
              {(props) => <Input {...props} type="date" defaultValue={values?.spentOn} />}
            </Field>
            <Field idPrefix={prefix} name="milestoneId" label="Milestone (optional)" state={state}>
              {(props) => <Select props={props} options={milestones} placeholder="Not linked to a milestone" value={values?.milestoneId} />}
            </Field>
          </div>
          <Field idPrefix={prefix} name="description" label="What was it for?" state={state}>
            {(props) => <Input {...props} maxLength={450} defaultValue={values?.description} />}
          </Field>
        </div>
      )}
    </ActionFormFields>
  );
}

export function ExpenseForm({ projectId, milestones, categories }: { projectId: string; milestones: Options; categories: string[] }) {
  return (
    <StatefulForm action={expenseAction.bind(null, projectId)} submitLabel="Record expense">
      <ExpenseFields milestones={milestones} categories={categories} prefix="expense" />
    </StatefulForm>
  );
}

/** "Correct" button that opens a prefilled correction form under an entry. */
export function CorrectEntry({
  projectId,
  money,
  schedules = [],
  receipt,
  expense,
}: {
  projectId: string;
  money: Pick<ProjectMoney, "grantOptions" | "milestoneOptions" | "expenseCategories">;
  schedules?: GrantInstalments[];
  receipt?: ReceiptRow;
  expense?: ExpenseRow;
}) {
  const [open, setOpen] = useState(false);
  const id = receipt?.id ?? expense?.id ?? "";
  const label = receipt ? `receipt of ${receipt.amount}` : `expense ${expense?.description}`;
  return (
    <div className="w-full">
      <Button type="button" variant="outline" size="sm" aria-expanded={open} aria-controls={`correct-${id}`} onClick={() => setOpen(!open)} aria-label={`Correct ${label}`}>
        {open ? "Close" : "Correct"}
      </Button>
      {open ? (
        <div id={`correct-${id}`} className="mt-3 rounded-lg border border-border bg-muted p-4">
          <p className="mb-3 text-xs text-muted-foreground">
            The original stays in the record. {receipt ? "It is cancelled by a reversal, and the figures below are recorded." : "The new figures replace it in all totals."}
          </p>
          {receipt ? (
            <StatefulForm action={correctReceiptAction.bind(null, projectId, receipt.id)} submitLabel="Save correction" footer="inline">
              <ReceiptFields grants={money.grantOptions} schedules={schedules} values={receipt} prefix={`fix-${id}`} />
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <input type="checkbox" name="cancel" className="h-4 w-4 accent-primary" />
                Cancel this receipt only (the money was never received)
              </label>
            </StatefulForm>
          ) : (
            <StatefulForm action={expenseAction.bind(null, projectId)} submitLabel="Save correction" footer="inline">
              <ExpenseFields milestones={money.milestoneOptions} categories={money.expenseCategories} values={expense} prefix={`fix-${id}`} correcting />
            </StatefulForm>
          )}
        </div>
      ) : null}
    </div>
  );
}
