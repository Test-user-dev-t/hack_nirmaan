"use client";

import { useRef, useState } from "react";
import {
  createProposalVersionSchema, REPORTING_FREQUENCIES,
  type CreateProposalVersionInput, type FeasibilityRoundDto, type OpportunityDto,
} from "@nirman/shared";
import type { Choice } from "./opportunity-forms";
import { Button } from "@/components/ui/button";
import { Field, fieldsClass, formText, Notes, Select, submitWorkflow, WorkflowForm } from "./workflow-form";

type Milestone = CreateProposalVersionInput["milestones"][number];
type LineItem = CreateProposalVersionInput["lineItems"][number];
type Instalment = CreateProposalVersionInput["cashflow"][number];

function useRows<T>(initial: T[]) {
  const nextId = useRef(initial.length);
  const [rows, setRows] = useState(() => initial.map((value, id) => ({ id, value })));
  return {
    rows,
    add(value: T) {
      const id = nextId.current++;
      setRows((current) => [...current, { id, value }]);
    },
    remove(id: number) {
      setRows((current) => current.filter((row) => row.id !== id));
    },
    update(id: number, value: T) {
      setRows((current) => current.map((row) => row.id === id ? { id, value } : row));
    },
  };
}

const secondaryButton = "min-h-11 whitespace-normal border-[#003C7A] bg-white text-[#003C7A] hover:bg-white hover:underline focus-visible:ring-[#003C7A]";

export function ProposalEditor({ path, opportunity, initial, feasibility, staff }: {
  path: string;
  opportunity: OpportunityDto;
  initial?: CreateProposalVersionInput;
  feasibility?: FeasibilityRoundDto;
  staff: Choice[];
}) {
  const milestones = useRows<Milestone>(initial?.milestones ?? []);
  const items = useRows<LineItem>(initial?.lineItems ?? []);
  const instalments = useRows<Instalment>(initial?.cashflow ?? []);

  return (
    <WorkflowForm label="Save new proposal version" onSave={(form) => submitWorkflow(path, createProposalVersionSchema, {
      needAssessment: formText(form, "needAssessment"),
      objectives: formText(form, "objectives"),
      targetValue: formText(form, "targetValue"),
      unit: formText(form, "unit"),
      budget: formText(form, "budget"),
      timeline: { startDate: formText(form, "startDate"), endDate: formText(form, "endDate") },
      cadence: { frequency: formText(form, "frequency"), dayOfPeriod: Number(formText(form, "dayOfPeriod")) },
      milestones: milestones.rows.map(({ id, value }) => ({
        key: value.key, title: formText(form, `milestone-title-${id}`), targetDate: formText(form, `milestone-date-${id}`),
      })),
      lineItems: items.rows.map(({ id }) => ({
        milestoneKey: formText(form, `item-milestone-${id}`),
        title: formText(form, `item-title-${id}`),
        ownerId: formText(form, `item-owner-${id}`) || undefined,
        startDate: formText(form, `item-start-${id}`),
        dueDate: formText(form, `item-due-${id}`),
        budgetAmount: formText(form, `item-budget-${id}`),
      })),
      cashflow: instalments.rows.map(({ id }) => ({
        label: formText(form, `instalment-label-${id}`),
        amount: formText(form, `instalment-amount-${id}`),
        dueOn: formText(form, `instalment-due-${id}`),
      })),
    })}>
      <Notes label="Need assessment" name="needAssessment" defaultValue={initial?.needAssessment} required maxLength={12000} />
      <Notes label="Objectives" name="objectives" defaultValue={initial?.objectives ?? opportunity.targetSummary} required maxLength={12000} />
      <div className={fieldsClass}>
        <Field label="Target quantity" name="targetValue" inputMode="decimal" defaultValue={initial?.targetValue ?? feasibility?.feasibleTarget ?? opportunity.targetValue} required />
        <Field label="Target unit" name="unit" defaultValue={initial?.unit ?? opportunity.unit} required maxLength={50} />
        <Field label="Total budget (INR)" name="budget" inputMode="decimal" defaultValue={initial?.budget ?? feasibility?.budgetEstimate ?? undefined} required />
        <Field label="Timeline start" name="startDate" type="date" defaultValue={initial?.timeline.startDate} required />
        <Field label="Timeline end" name="endDate" type="date" defaultValue={initial?.timeline.endDate} required />
        <Select label="Reporting frequency" name="frequency" defaultValue={initial?.cadence.frequency ?? "MONTHLY"} required>
          {REPORTING_FREQUENCIES.map((frequency) => (
            <option key={frequency} value={frequency}>{frequency.charAt(0) + frequency.slice(1).toLowerCase()}</option>
          ))}
        </Select>
        <Field label="Report due day in the following month" name="dayOfPeriod" type="number"
          min={1} max={31} defaultValue={initial?.cadence.dayOfPeriod ?? 1} required />
      </div>
      <fieldset className="min-w-0 space-y-3 border-t border-[#003C7A]/25 pt-3">
        <legend className="pr-2 font-semibold">Milestones</legend>
        {milestones.rows.map(({ id, value }, index) => (
          <fieldset key={id} className="min-w-0 space-y-2 rounded-lg border border-[#003C7A]/25 p-3">
            <legend className="px-1 text-sm font-semibold">Milestone {index + 1}</legend>
            <div className={fieldsClass}>
              <Field label="Title" name={`milestone-title-${id}`} value={value.title} required maxLength={200}
                onChange={(event) => milestones.update(id, { ...value, title: event.target.value })} />
              <Field label="Target date" name={`milestone-date-${id}`} type="date" defaultValue={value.targetDate} required />
            </div>
            <Button type="button" variant="outline" className={secondaryButton}
              onClick={() => milestones.remove(id)} aria-label={`Remove milestone ${index + 1}`}>
              Remove milestone
            </Button>
          </fieldset>
        ))}
        <Button type="button" variant="outline" className={secondaryButton} disabled={milestones.rows.length >= 100}
          onClick={() => milestones.add({ key: globalThis.crypto.randomUUID(), title: "", targetDate: "" })}>
          Add milestone
        </Button>
      </fieldset>
      <fieldset className="min-w-0 space-y-3 border-t border-[#003C7A]/25 pt-3">
        <legend className="pr-2 font-semibold">Line items</legend>
        {items.rows.map(({ id, value }, index) => (
          <fieldset key={id} className="min-w-0 space-y-2 rounded-lg border border-[#003C7A]/25 p-3">
            <legend className="px-1 text-sm font-semibold">Line item {index + 1}</legend>
            <div className={fieldsClass}>
              <Select label="Milestone" name={`item-milestone-${id}`} defaultValue={value.milestoneKey} required>
                <option value="" disabled>Choose a milestone</option>
                {milestones.rows.map((row, position) => (
                  <option key={row.id} value={row.value.key}>{row.value.title || `Milestone ${position + 1}`}</option>
                ))}
              </Select>
              <Select label="Operations owner (optional)" name={`item-owner-${id}`} defaultValue={value.ownerId ?? ""}>
                <option value="">Unassigned</option>
                {staff.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </Select>
              <Field label="Title" name={`item-title-${id}`} defaultValue={value.title} maxLength={200} required />
              <Field label="Start date" name={`item-start-${id}`} type="date" defaultValue={value.startDate} required />
              <Field label="Due date" name={`item-due-${id}`} type="date" defaultValue={value.dueDate} required />
              <Field label="Budget (INR)" name={`item-budget-${id}`} inputMode="decimal" defaultValue={value.budgetAmount} required />
            </div>
            <Button type="button" variant="outline" className={secondaryButton}
              onClick={() => items.remove(id)} aria-label={`Remove line item ${index + 1}`}>Remove line item</Button>
          </fieldset>
        ))}
        <Button type="button" variant="outline" className={secondaryButton}
          disabled={!milestones.rows.length || items.rows.length >= 250}
          onClick={() => items.add({ milestoneKey: "", title: "", startDate: "", dueDate: "", budgetAmount: "" })}>
          Add line item
        </Button>
      </fieldset>
      <fieldset className="min-w-0 space-y-3 border-t border-[#003C7A]/25 pt-3">
        <legend className="pr-2 font-semibold">Cash flow</legend>
        {instalments.rows.map(({ id, value }, index) => (
          <fieldset key={id} className="min-w-0 space-y-2 rounded-lg border border-[#003C7A]/25 p-3">
            <legend className="px-1 text-sm font-semibold">Instalment {index + 1}</legend>
            <div className={fieldsClass}>
              <Field label="Label" name={`instalment-label-${id}`} defaultValue={value.label} maxLength={200} required />
              <Field label="Amount (INR)" name={`instalment-amount-${id}`} inputMode="decimal" defaultValue={value.amount} required />
              <Field label="Due date" name={`instalment-due-${id}`} type="date" defaultValue={value.dueOn} required />
            </div>
            <Button type="button" variant="outline" className={secondaryButton}
              onClick={() => instalments.remove(id)} aria-label={`Remove instalment ${index + 1}`}>Remove instalment</Button>
          </fieldset>
        ))}
        <Button type="button" variant="outline" className={secondaryButton} disabled={instalments.rows.length >= 100}
          onClick={() => instalments.add({ label: "", amount: "", dueOn: "" })}>Add instalment</Button>
      </fieldset>
    </WorkflowForm>
  );
}
