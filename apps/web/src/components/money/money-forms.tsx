"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { ALLOWED_IMAGE_MIME_TYPES, MAX_PHOTO_SIZE_BYTES, type ExpenseRow, type ProjectMoney, type ReceiptRow } from "@nirman/shared";
import { ActionForm, Field } from "@/components/projects/form-parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { FormState } from "@/lib/form-state";
import { correctReceiptAction, receiptAction } from "@/lib/money-actions";
import { apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { toFormState } from "@/lib/form-state";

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

function ReceiptFields({ grants, values, prefix }: { grants: Options; values?: ReceiptRow; prefix: string }) {
  return (
    <ActionFormFields>
      {(state) => (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field idPrefix={prefix} name="grantId" label="Grant" state={state}>
            {(props) => <Select props={props} options={grants} placeholder="Choose a grant" value={values?.grantId} />}
          </Field>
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

export function ReceiptForm({ projectId, grants }: { projectId: string; grants: Options }) {
  return (
    <StatefulForm action={receiptAction.bind(null, projectId)} submitLabel="Record receipt">
      <ReceiptFields grants={grants} prefix="receipt" />
    </StatefulForm>
  );
}

const BILL_TYPES = ["application/pdf", ...ALLOWED_IMAGE_MIME_TYPES];

async function saveExpense(projectId: string, _state: FormState, formData: FormData): Promise<FormState> {
  const base = `/api/projects/${encodeURIComponent(projectId)}/money/expenses`;
  const file = formData.get("billBlobName");
  const fields = Object.fromEntries(formData);
  delete fields.billBlobName;
  const payload: Record<string, unknown> = fields;

  try {
    if (file instanceof File && file.size > 0 && Number(payload.amount) !== 0) {
      if (!BILL_TYPES.includes(file.type) || file.size > MAX_PHOTO_SIZE_BYTES) {
        return {
          ok: false,
          message: "Please fix the highlighted fields.",
          fieldErrors: { billBlobName: "Choose a PDF, JPEG, PNG or WebP up to 10 MB." },
        };
      }
      const { uploadUrl, blobName } = await apiPost<{ uploadUrl: string; blobName: string }>(
        `${base}/bill-upload`, { contentType: file.type, sizeBytes: file.size }
      );
      const upload = await fetch(uploadUrl, {
        method: "PUT", headers: { "Content-Type": file.type, "x-ms-blob-type": "BlockBlob" }, body: file,
      });
      if (!upload.ok) throw new Error("Upload failed.");
      payload.billBlobName = blobName;
    }
    await apiPost(base, payload);
    return { ok: true, message: payload.supersedesId ? "Correction recorded." : "Expense recorded.", fieldErrors: {} };
  } catch (error) {
    if (error instanceof ApiRequestError && error.status < 500) return toFormState(error);
    return { ok: false, message: "The expense could not be saved. Check your connection and try again.", fieldErrors: {} };
  }
}

function ExpenseFields({ milestones, categories, values, prefix }: {
  milestones: Options;
  categories: string[];
  values?: ExpenseRow & { hasBill?: boolean };
  prefix: string;
}) {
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
                  options={categories.map((category) => ({ id: category, label: category }))}
                  placeholder="Choose a category"
                  value={values && categories.includes(values.category) ? values.category : undefined}
                />
              )}
            </Field>
            <Field idPrefix={prefix} name="amount" label="Amount spent" hint={values ? "Enter 0 to cancel this entry." : undefined} state={state}>
              {(props) => <Input {...props} inputMode="decimal" defaultValue={values?.amount} />}
            </Field>
            <Field idPrefix={prefix} name="spentOn" label="Date spent" state={state}>
              {(props) => <Input {...props} type="date" defaultValue={values?.spentOn} />}
            </Field>
            <Field idPrefix={prefix} name="milestoneId" label="Milestone (optional)" state={state}>
              {(props) => <Select props={props} options={milestones} placeholder="Choose a milestone" value={values?.milestoneId} />}
            </Field>
          </div>
          <Field idPrefix={prefix} name="description" label="What was it for?" state={state}>
            {(props) => <Input {...props} maxLength={450} defaultValue={values?.description} />}
          </Field>
          <Field idPrefix={prefix} name="billBlobName" label={values?.hasBill ? "Replace receipt or bill (optional)" : "Receipt or bill (optional)"}
            hint={values?.hasBill ? "Leave this blank to keep the current bill. PDF or image, up to 10 MB." : "PDF, JPEG, PNG or WebP, up to 10 MB."} state={state}>
            {(props) => <Input {...props} type="file" accept={BILL_TYPES.join(",")} />}
          </Field>
        </div>
      )}
    </ActionFormFields>
  );
}

export function ExpenseForm({ projectId, milestones, categories }: { projectId: string; milestones: Options; categories: string[] }) {
  return (
    <StatefulForm action={saveExpense.bind(null, projectId)} submitLabel="Record expense">
      <ExpenseFields milestones={milestones} categories={categories} prefix="expense" />
    </StatefulForm>
  );
}

/** "Correct" button that opens a prefilled correction form under an entry. */
export function CorrectEntry({
  projectId,
  money,
  receipt,
  expense,
}: {
  projectId: string;
  money: Pick<ProjectMoney, "grantOptions" | "milestoneOptions" | "expenseCategories">;
  receipt?: ReceiptRow;
  expense?: ExpenseRow & { hasBill?: boolean };
}) {
  const [open, setOpen] = useState(false);
  const id = receipt?.id ?? expense?.id ?? "";
  const label = receipt ? `receipt of ${receipt.amount}` : `expense ${expense?.description}`;
  return (
    <div className="w-full">
      <Button type="button" variant="outline" size="sm" aria-expanded={open} aria-controls={`correct-${id}`} onClick={() => setOpen(!open)} aria-label={open ? `Close correction for ${label}` : expense?.check?.decision === "QUERIED" ? `Respond with a correction for ${label}` : `Correct ${label}`}>
        {open ? "Close" : expense?.check?.decision === "QUERIED" ? "Respond with a correction" : "Correct"}
      </Button>
      {open ? (
        <div id={`correct-${id}`} className="mt-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
          <p className="mb-3 text-xs text-slate-600">
            The original stays in the record. {receipt ? "It is cancelled by a reversal, and the figures below are recorded." : "The new figures replace it in all totals."}
          </p>
          {receipt ? (
            <StatefulForm action={correctReceiptAction.bind(null, projectId, receipt.id)} submitLabel="Save correction" footer="inline">
              <ReceiptFields grants={money.grantOptions} values={receipt} prefix={`fix-${id}`} />
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" name="cancel" className="h-4 w-4 accent-indigo-600" />
                Cancel this receipt only (the money was never received)
              </label>
            </StatefulForm>
          ) : (
            <StatefulForm action={saveExpense.bind(null, projectId)} submitLabel="Save correction" footer="inline">
              <ExpenseFields milestones={money.milestoneOptions} categories={money.expenseCategories} values={expense} prefix={`fix-${id}`} />
            </StatefulForm>
          )}
        </div>
      ) : null}
    </div>
  );
}
