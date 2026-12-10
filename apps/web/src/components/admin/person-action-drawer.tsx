"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PROJECT_ROLE_LABELS, ROLE_LABELS, ROLES, type ProjectRole, type StaffRole } from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { apiGet, apiPatch, apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import type { PersonAction } from "./people-directory";

type ProjectAssignment = { id: string; code: string; name: string; role: ProjectRole | null; siteName: string | null };

const actions = {
  projects: { title: "Projects", description: "Project assignments and linked funder projects." },
  role: { title: "Change role", description: "This changes what this person can see and do across Nirmaan." },
  disable: { title: "Disable account", description: "This signs the person out and blocks new sign-ins immediately." },
  enable: { title: "Re-enable account", description: "This lets the person sign in again with their existing access." },
  revoke: { title: "Revoke portal access", description: "This removes the contact’s access to this funder’s portal." },
};

function PersonProjects({ id }: { id: string }) {
  const [projects, setProjects] = useState<ProjectAssignment[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    apiGet<{ projects: ProjectAssignment[] }>(`/api/people/${id}/projects`)
      .then((response) => { if (active) setProjects(response.projects); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [id, attempt]);

  if (error) return <Alert variant="error" title="Could not load projects">
    <Button size="sm" variant="outline" onClick={() => { setError(false); setAttempt((value) => value + 1); }}>Try again</Button>
  </Alert>;
  if (!projects) return <p role="status" className="text-sm text-slate-600">Loading projects…</p>;
  if (!projects.length) return <p className="text-sm text-slate-600">This person has no project assignments or active funder links.</p>;
  return (
    <ul className="divide-y divide-slate-200">
      {projects.map(({ id, code, name, role, siteName }) => (
        <li key={id} className="space-y-1 py-3">
          <Link className="break-words font-semibold text-indigo-700 underline" href={`/projects/${id}?tab=team`}>{code} · {name}</Link>
          <p className="text-sm text-slate-600">{[role ? PROJECT_ROLE_LABELS[role] : "Funder project", siteName].filter(Boolean).join(" · ")}</p>
        </li>
      ))}
    </ul>
  );
}

export function PersonActionDrawer({ action, onClose, onSave }: {
  action: PersonAction; onClose: () => void; onSave: () => Promise<void>;
}) {
  const { person, type } = action;
  const [role, setRole] = useState<StaffRole>("projectCount" in person ? person.role : "ops");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { title, description } = actions[type];

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const path = `/api/people/${person.id}`;
      if (type === "role") await apiPatch(`${path}/role`, { role });
      if (type === "disable") await apiPost(`${path}/disable`, { reason: reason.trim() });
      if (type === "enable") await apiPost(`${path}/enable`, {});
      if (type === "revoke" && "contactId" in person) await apiPost(`/api/people/contacts/${person.contactId}/revoke`, {});
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not save the change. Try again.");
      setBusy(false);
      return;
    }

    toast.success("Access updated.");
    onClose();
    await onSave().catch(() => toast.error("Access was updated. Reload the page to refresh the directory."));
  }

  return (
    <Drawer open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DrawerContent title={`${title} · ${person.name}`} description={description}>
        {type === "projects" ? <PersonProjects id={person.id} /> : (
          <form className="space-y-4" onSubmit={save}>
            {type === "role" ? (
              <div className="space-y-1">
                <Label htmlFor="change-person-role">New role</Label>
                <NativeSelect id="change-person-role" value={role} onChange={(event) => setRole(event.target.value as StaffRole)}>
                  {ROLES.map((option) => <option key={option} value={option}>{ROLE_LABELS[option]}</option>)}
                </NativeSelect>
              </div>
            ) : null}
            {type === "disable" ? (
              <div className="space-y-1">
                <Label htmlFor="disable-reason">Reason for disabling</Label>
                <Textarea id="disable-reason" value={reason} onChange={(event) => setReason(event.target.value)} required maxLength={500} />
              </div>
            ) : null}
            {error ? <Alert role="alert" variant="error" title={error} /> : null}
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
              <Button
                type="submit"
                variant={type === "disable" || type === "revoke" ? "destructive" : "default"}
                loading={busy}
                disabled={(type === "role" && role === person.role) || (type === "disable" && !reason.trim())}
              >
                {type === "role" ? "Save role" : title}
              </Button>
            </div>
          </form>
        )}
      </DrawerContent>
    </Drawer>
  );
}
