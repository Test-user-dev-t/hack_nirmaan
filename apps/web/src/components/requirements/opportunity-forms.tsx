"use client";

import {
  askFeasibilitySchema, convertOpportunitySchema, createOpportunitySchema, respondFeasibilitySchema,
  type CreateProjectOptions, type FeasibilityRoundDto,
} from "@nirman/shared";
import { apiPost } from "@/lib/api-client";
import { Field, fieldsClass, formText, Notes, parseForm, Select, submitWorkflow, WorkflowForm } from "./workflow-form";

export type Choice = { id: string; name: string };

export function CreateOpportunityForm({ partners, programs }: { partners: Choice[]; programs: Choice[] }) {
  if (!partners.length || !programs.length) return <p>Add a funder and a programme before recording a requirement.</p>;

  return (
    <WorkflowForm label="Create opportunity" onSave={async (form) => {
      const body = parseForm(createOpportunitySchema, {
        partnerId: formText(form, "partnerId"),
        programTemplateId: formText(form, "programTemplateId"),
        title: formText(form, "title"),
        region: formText(form, "region"),
        targetSummary: formText(form, "targetSummary"),
        targetValue: formText(form, "targetValue"),
        unit: formText(form, "unit"),
        periodMonths: Number(formText(form, "periodMonths")),
      });
      const opportunity = await apiPost<{ id: string }>("/api/opportunities", body);
      return `/opportunities/${encodeURIComponent(opportunity.id)}`;
    }}>
      <div className={fieldsClass}>
        <Field label="Opportunity title" name="title" required maxLength={200} />
        <Field label="Region" name="region" required maxLength={200} />
        <Select label="Funder" name="partnerId" required defaultValue="">
          <option value="" disabled>Choose a funder</option>
          {partners.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </Select>
        <Select label="Programme" name="programTemplateId" required defaultValue="">
          <option value="" disabled>Choose a programme</option>
          {programs.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </Select>
        <Field label="Target quantity" name="targetValue" inputMode="decimal" required />
        <Field label="Target unit" name="unit" required maxLength={50} />
        <Field label="Period in months" name="periodMonths" type="number" min={1} step={1} required />
      </div>
      <Notes label="Donor requirement" name="targetSummary" required maxLength={2000} />
    </WorkflowForm>
  );
}

export function AskFeasibilityForm({ path, staff }: { path: string; staff: Choice[] }) {
  if (!staff.length) return <p>No Operations staff are available to assign.</p>;
  return (
    <WorkflowForm label="Send feasibility request" reset onSave={(form) => submitWorkflow(path, askFeasibilitySchema, {
      requestedFromId: formText(form, "requestedFromId"),
      askNote: formText(form, "askNote"),
    })}>
      <Select label="Assign to Operations" name="requestedFromId" required defaultValue="">
        <option value="" disabled>Choose a person</option>
        {staff.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </Select>
      <Notes label="Plan-of-action request" name="askNote" required maxLength={2000} />
    </WorkflowForm>
  );
}

export function RespondFeasibilityForm({ round }: { round: FeasibilityRoundDto }) {
  return (
    <WorkflowForm label="Submit response" onSave={(form) => submitWorkflow(
      `/api/feasibility/${encodeURIComponent(round.id)}/respond`, respondFeasibilitySchema, {
        feasibleTarget: formText(form, "feasibleTarget"),
        resourcesNeeded: formText(form, "resourcesNeeded"),
        budgetEstimate: formText(form, "budgetEstimate"),
        timelineMonths: Number(formText(form, "timelineMonths")),
        response: formText(form, "response"),
      },
    )}>
      <div className={fieldsClass}>
        <Field label="Feasible target quantity" name="feasibleTarget" inputMode="decimal" required />
        <Field label="Budget estimate (INR)" name="budgetEstimate" inputMode="decimal" required />
        <Field label="Timeline in months" name="timelineMonths" type="number" min={1} step={1} required />
      </div>
      <Notes label="Resources needed" name="resourcesNeeded" maxLength={2000} required />
      <Notes label="Feasibility response and proposed changes" name="response" maxLength={4000} required />
    </WorkflowForm>
  );
}

export function ConvertOpportunityForm({ path, grants }: { path: string; grants: CreateProjectOptions["grants"] }) {
  return (
    <WorkflowForm label="Convert to project" onSave={async (form) => {
      const body = parseForm(convertOpportunitySchema, {
        code: formText(form, "code"),
        grantId: formText(form, "grantId") || undefined,
      });
      const project = await apiPost<{ id: string }>(`${path}/convert`, body);
      return `/projects/${encodeURIComponent(project.id)}`;
    }}>
      <div className={fieldsClass}>
        <Field label="Project code" name="code" required />
        {grants.length > 0 && (
          <Select label="Existing grant (optional)" name="grantId" defaultValue="">
            <option value="">Let conversion create the grant</option>
            {grants.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </Select>
        )}
      </div>
    </WorkflowForm>
  );
}
