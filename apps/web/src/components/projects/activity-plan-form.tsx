"use client";

import type { ActivityDto } from "@nirman/shared";
import { useId } from "react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { FormAction } from "./form-parts";
import { ActionForm, Field } from "./form-parts";

interface ActivityPlanFormProps {
  action: FormAction;
  submitLabel: string;
  members: { id: string; name: string }[];
  sites: { id: string; name: string }[];
  activity?: ActivityDto;
}

export function ActivityPlanForm({ action, submitLabel, members, sites, activity }: ActivityPlanFormProps) {
  const id = useId();
  return (
    <ActionForm action={action} submitLabel={submitLabel} footer="inline">
      {(state) => (
        <>
          <Field idPrefix={id} name="title" label="Activity" state={state}>
            {(props) => <Input {...props} required maxLength={200} defaultValue={activity?.title ?? ""} />}
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field idPrefix={id} name="ownerId" label="Owner" state={state}>
              {(props) => (
                <NativeSelect {...props} defaultValue={activity?.ownerId ?? ""}>
                  <option value="">Unassigned</option>
                  {members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
                </NativeSelect>
              )}
            </Field>
            <Field idPrefix={id} name="dueDate" label="Due date (optional)" state={state}>
              {(props) => <Input {...props} type="date" defaultValue={activity?.dueDate ?? ""} />}
            </Field>
          </div>
          {!activity && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field idPrefix={id} name="startDate" label="Start date (optional)" state={state}>
                {(props) => <Input {...props} type="date" />}
              </Field>
              <Field idPrefix={id} name="budgetAmount" label="Budget (INR, optional)" state={state}>
                {(props) => <Input {...props} inputMode="decimal" />}
              </Field>
            </div>
          )}
          {sites.length ? (
            <Field idPrefix={id} name="siteId" label="Site (optional)" state={state}>
              {(props) => (
                <NativeSelect {...props} defaultValue={activity?.siteId ?? ""}>
                  <option value="">Project-wide</option>
                  {sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}
                </NativeSelect>
              )}
            </Field>
          ) : null}
          <Field idPrefix={id} name="expectedEvidence" label="Evidence to collect (optional)" state={state}>
            {(props) => <Textarea {...props} rows={2} maxLength={500} defaultValue={activity?.expectedEvidence ?? ""} />}
          </Field>
        </>
      )}
    </ActionForm>
  );
}
