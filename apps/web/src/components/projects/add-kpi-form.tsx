"use client";

import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  FREQUENCY_LABELS,
  KPI_AGGREGATION_LABELS,
  KPI_TYPE_LABELS,
} from "@/modules/projects/labels";
import { addKpiAction } from "@/modules/projects/actions";
import { ActionForm, Field } from "./form-parts";

function options(labels: Record<string, string>) {
  return Object.entries(labels).map(([value, label]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ));
}

interface AddKpiFormProps {
  projectId: string;
  milestones: { id: string; title: string }[];
}

export function AddKpiForm({ projectId, milestones }: AddKpiFormProps) {
  const id = "kpi";
  return (
    <ActionForm action={addKpiAction.bind(null, projectId)} submitLabel="Add KPI">
      {(state) => (
        <>
          <Field idPrefix={id} name="name" label="KPI name" state={state}>
            {(props) => <Input {...props} required maxLength={200} />}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field idPrefix={id} name="unit" label="Unit" state={state} hint="For example students or sessions">
              {(props) => <Input {...props} required maxLength={50} />}
            </Field>
            <Field idPrefix={id} name="type" label="Type" state={state}>
              {(props) => (
                <NativeSelect {...props} required defaultValue="">
                  <option value="" disabled>
                    Choose a type
                  </option>
                  {options(KPI_TYPE_LABELS)}
                </NativeSelect>
              )}
            </Field>
            <Field idPrefix={id} name="aggregation" label="How values are combined" state={state}>
              {(props) => (
                <NativeSelect {...props} required defaultValue="">
                  <option value="" disabled>
                    Choose one
                  </option>
                  {options(KPI_AGGREGATION_LABELS)}
                </NativeSelect>
              )}
            </Field>
            <Field idPrefix={id} name="frequency" label="Reporting frequency" state={state}>
              {(props) => <NativeSelect {...props}>{options(FREQUENCY_LABELS)}</NativeSelect>}
            </Field>
            <Field idPrefix={id} name="targetValue" label="Target" state={state}>
              {(props) => <Input {...props} required inputMode="decimal" />}
            </Field>
            <Field idPrefix={id} name="deadline" label="Deadline" state={state}>
              {(props) => <Input {...props} type="date" required />}
            </Field>
          </div>
          <Field idPrefix={id} name="milestoneId" label="Milestone (optional)" state={state}>
            {(props) => (
              <NativeSelect {...props} defaultValue="">
                <option value="">No milestone</option>
                {milestones.map((milestone) => (
                  <option key={milestone.id} value={milestone.id}>
                    {milestone.title}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
        </>
      )}
    </ActionForm>
  );
}
