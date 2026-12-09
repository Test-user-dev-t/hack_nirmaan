"use client";

import { FUND_ORIGIN_LABELS, FUND_ORIGINS, PARTNER_KIND_LABELS, PARTNER_KINDS, type GrantSummary, type PartnerListItem } from "@nirman/shared";
import { CardActionForm, Field } from "@/components/projects/form-parts";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  createGrantAction,
  createPartnerAction,
  setFundingAction,
  updateGrantAction,
  updatePartnerAction,
} from "@/lib/partner-actions";

type PartnerValues = Pick<PartnerListItem, "name" | "contactName" | "contactEmail" | "kind">;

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
        <div className="space-y-4">
          <Field idPrefix="partner" name="name" label="Partner name" state={state}>
            {(props) => <Input {...props} required maxLength={200} defaultValue={values?.name} />}
          </Field>
          <Field idPrefix="partner" name="kind" label="Funder type" state={state}>
            {(props) => (
              <NativeSelect {...props} defaultValue={values?.kind ?? "CORPORATE"}>
                {PARTNER_KINDS.map((kind) => <option key={kind} value={kind}>{PARTNER_KIND_LABELS[kind]}</option>)}
              </NativeSelect>
            )}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field idPrefix="partner" name="contactName" label="Contact person (optional)" state={state}>
              {(props) => <Input {...props} maxLength={200} defaultValue={values?.contactName ?? ""} />}
            </Field>
            <Field idPrefix="partner" name="contactEmail" label="Contact email (optional)" state={state}>
              {(props) => <Input {...props} type="email" maxLength={254} defaultValue={values?.contactEmail ?? ""} />}
            </Field>
          </div>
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
          <Field idPrefix="grant" name="fundOrigin" label="Funding source" state={state}>
            {(props) => (
              <NativeSelect {...props} defaultValue={grant?.fundOrigin ?? "DOMESTIC"}>
                {FUND_ORIGINS.map((origin) => <option key={origin} value={origin}>{FUND_ORIGIN_LABELS[origin]}</option>)}
              </NativeSelect>
            )}
          </Field>
          <Field idPrefix="grant" name="restriction" label="Funding restriction (optional)" state={state}>
            {(props) => <Input {...props} maxLength={200} defaultValue={grant?.restriction ?? ""} />}
          </Field>
          <Field idPrefix="grant" name="onBehalfOf" label="On behalf of (optional)" state={state}>
            {(props) => <Input {...props} maxLength={200} defaultValue={grant?.onBehalfOf ?? ""} />}
          </Field>
          <Field idPrefix="grant" name="unitCost" label="Cost per unit (optional)" state={state}>
            {(props) => <Input {...props} inputMode="decimal" defaultValue={grant?.unitCost ?? ""} />}
          </Field>
          <Field idPrefix="grant" name="unitLabel" label="Unit name (optional)" state={state}>
            {(props) => <Input {...props} maxLength={60} defaultValue={grant?.unitLabel ?? ""} />}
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
