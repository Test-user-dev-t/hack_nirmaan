"use client";

import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { createProjectAction } from "@/modules/projects/actions";
import { ActionForm, Field } from "./form-parts";

interface CreateProjectFormProps {
  grants: { id: string; label: string }[];
  users: { id: string; name: string; email: string; role: string }[];
  currentUserId: string;
  creatorAlwaysMember: boolean;
}

export function CreateProjectForm({
  grants,
  users,
  currentUserId,
  creatorAlwaysMember,
}: CreateProjectFormProps) {
  const id = "project";
  return (
    <ActionForm action={createProjectAction} submitLabel="Create project">
      {(state) => (
        <>
          <Field idPrefix={id} name="code" label="Project code" state={state} hint="For example NIR-2026-02">
            {(props) => <Input {...props} required maxLength={32} />}
          </Field>
          <Field idPrefix={id} name="name" label="Project name" state={state}>
            {(props) => <Input {...props} required maxLength={200} />}
          </Field>
          <Field idPrefix={id} name="description" label="Description (optional)" state={state}>
            {(props) => <Textarea {...props} maxLength={2000} />}
          </Field>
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
          <div className="grid gap-4 sm:grid-cols-2">
            <Field idPrefix={id} name="startDate" label="Start date" state={state}>
              {(props) => <Input {...props} type="date" required />}
            </Field>
            <Field idPrefix={id} name="endDate" label="End date" state={state}>
              {(props) => <Input {...props} type="date" required />}
            </Field>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-slate-800">Members</legend>
            {creatorAlwaysMember ? (
              <p className="text-xs text-slate-500">You are always added to projects you create.</p>
            ) : null}
            {users.map((user) => {
              const locked = creatorAlwaysMember && user.id === currentUserId;
              return (
                <label key={user.id} className="flex items-start gap-3 rounded-md border border-slate-200 p-3 text-sm">
                  <input
                    type="checkbox"
                    name="memberIds"
                    value={user.id}
                    className="mt-0.5 h-4 w-4 accent-teal-700"
                    defaultChecked={locked}
                    disabled={locked}
                  />
                  <span className="min-w-0 break-words">
                    <span className="font-medium">{user.name}</span>{" "}
                    <span className="text-slate-500">
                      ({user.role}, {user.email})
                    </span>
                  </span>
                </label>
              );
            })}
            {state.fieldErrors.memberIds ? (
              <p className="text-sm text-red-700">{state.fieldErrors.memberIds}</p>
            ) : null}
          </fieldset>
        </>
      )}
    </ActionForm>
  );
}
