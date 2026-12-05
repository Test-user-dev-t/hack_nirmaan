"use client";

import type { GrantSummary, PartnerListItem } from "@nirman/shared";
import { ActionForm, Field } from "@/components/projects/form-parts";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  createGrantAction,
  createPartnerAction,
  setFundingAction,
  updateGrantAction,
  updatePartnerAction,
} from "@/lib/partner-actions";

type PartnerValues = Pick<PartnerListItem, "name" | "contactName" | "contactEmail">;

export function PartnerForm({ partnerId, values }: { partnerId?: string; values?: PartnerValues }) {
  const action = partnerId ? updatePartnerAction.bind(null, partnerId) : createPartnerAction;
  return (
    <ActionForm action={action} submitLabel={partnerId ? "Save partner" : "Add partner"}>
      {(state) => (
        <div className="grid gap-4 sm:grid-cols-3">
          <Field idPrefix="partner" name="name" label="Partner name" state={state}>
            {(props) => <Input {...props} required maxLength={200} defaultValue={values?.name} />}
          </Field>
          <Field idPrefix="partner" name="contactName" label="Contact person (optional)" state={state}>
            {(props) => <Input {...props} maxLength={200} defaultValue={values?.contactName ?? ""} />}
          </Field>
          <Field idPrefix="partner" name="contactEmail" label="Contact email (optional)" state={state}>
            {(props) => <Input {...props} type="email" maxLength={254} defaultValue={values?.contactEmail ?? ""} />}
          </Field>
        </div>
      )}
    </ActionForm>
  );
}

export function GrantForm({ partnerId, grant }: { partnerId?: string; grant?: GrantSummary }) {
  const action = grant ? updateGrantAction.bind(null, grant.id) : createGrantAction.bind(null, partnerId ?? "");
  return (
    <ActionForm action={action} submitLabel={grant ? "Save grant" : "Add grant"}>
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
    </ActionForm>
  );
}

export function FundingForm({ grantId, projects }: { grantId: string; projects: { id: string; label: string }[] }) {
  return (
    <ActionForm action={setFundingAction.bind(null, grantId)} submitLabel="Save allocation">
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
    </ActionForm>
  );
}
