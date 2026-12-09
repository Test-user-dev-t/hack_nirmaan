"use client";

import { useState, type FormEvent } from "react";
import {
  ALL_ROLES,
  ROLE_LABELS,
  createPersonSchema,
  type PeopleOptions,
  type Role,
} from "@nirman/shared";
import { LabelledField } from "@/components/submissions/labelled-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { AdminDialog } from "./admin-dialog";
import { AdminFormError } from "./admin-form-error";
import type { AdminAccount } from "./accounts-data";
import { TemporaryPassword } from "./temporary-password";

function createPassword(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function CreateAccount({
  partners,
  sites,
  onCreated,
  onClose,
}: Pick<PeopleOptions, "partners" | "sites"> & {
  onCreated: (account: AdminAccount) => void;
  onClose: () => void;
}) {
  const [role, setRole] = useState<Role | "">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [password, setPassword] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const data = new FormData(event.currentTarget);
    const site = sites.find((option) => option.id === data.get("siteId"));
    const result = createPersonSchema.safeParse({
      name: data.get("name"),
      email: data.get("email"),
      role,
      password: createPassword(),
      partnerId: data.get("partnerId"),
      projectId: site?.projectId,
      siteId: site?.id,
    });
    setError(null);
    setFields({});
    if (!result.success) {
      setFields(Object.fromEntries(result.error.issues.map((issue) => [String(issue.path[0]), issue.message])));
      return;
    }

    setBusy(true);
    try {
      const { id } = await apiPost<{ id: string }>("/api/people", result.data);
      const { name, email, role } = result.data;
      onCreated({ id, name, email, role, disabledAt: null });
      setPassword(result.data.password);
    } catch (error) {
      setError(error);
      if (error instanceof ApiRequestError) setFields(error.fieldErrors);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminDialog title={password ? "Account created" : "Create account"} busy={busy} onClose={onClose}>
      {(close) => password ? (
        <TemporaryPassword password={password} onDone={close} />
      ) : (
        <form className="space-y-4" onSubmit={submit}>
          <AdminFormError error={error} />
          <LabelledField id="account-name" label="Full name" error={fields.name}>
            {(props) => <Input {...props} name="name" autoComplete="off" required maxLength={120} />}
          </LabelledField>
          <LabelledField id="account-email" label="Email" error={fields.email}>
            {(props) => <Input {...props} name="email" type="email" autoComplete="off" required />}
          </LabelledField>
          <LabelledField id="account-phone" label="Phone" hint="Phone recording is unavailable for direct account creation.">
            {(props) => <Input {...props} type="tel" disabled />}
          </LabelledField>
          <LabelledField id="account-role" label="Role" error={fields.role}>
            {(props) => (
              <NativeSelect {...props} name="role" value={role} onChange={(event) => setRole(event.target.value as Role | "")} required>
                <option value="">Choose a role</option>
                {ALL_ROLES.map((value) => <option key={value} value={value}>{ROLE_LABELS[value]}</option>)}
              </NativeSelect>
            )}
          </LabelledField>
          {role === "donor" && (
            <LabelledField id="account-partner" label="Donor partner" error={fields.partnerId}>
              {(props) => (
                <NativeSelect {...props} name="partnerId" required defaultValue="">
                  <option value="" disabled>{partners.length ? "Choose a partner" : "No donor partners available"}</option>
                  {partners.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                </NativeSelect>
              )}
            </LabelledField>
          )}
          {role === "field" && (
            <LabelledField id="account-site" label="Project site" error={fields.siteId ?? fields.projectId}>
              {(props) => (
                <NativeSelect {...props} name="siteId" required defaultValue="">
                  <option value="" disabled>{sites.length ? "Choose a project site" : "No sites available"}</option>
                  {sites.map(({ id, projectName, name }) => <option key={id} value={id}>{projectName} · {name}</option>)}
                </NativeSelect>
              )}
            </LabelledField>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={close}>Cancel</Button>
            <Button type="submit" loading={busy}>Create account</Button>
          </div>
        </form>
      )}
    </AdminDialog>
  );
}
