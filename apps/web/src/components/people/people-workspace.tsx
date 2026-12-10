"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus, ShieldOff, UserCheck, UserPlus } from "lucide-react";
import { ROLES, type PeopleOptions, type Role, type StaffRole } from "@nirman/shared";
import { apiGet, apiPatch, apiPost } from "@/lib/api-client";
import { ROLE_NAMES } from "@/components/layout/nav-items";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { toast } from "@/components/ui/toast";

export function PeopleWorkspace({
  currentUserId,
  initialData,
}: {
  currentUserId: string;
  initialData: PeopleOptions;
}) {
  const router = useRouter();
  const [data, setData] = useState(initialData);
  const [showCreate, setShowCreate] = useState(false);

  const [role, setRole] = useState<Role>("ops");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [siteId, setSiteId] = useState(initialData.sites[0]?.id ?? "");
  const [partnerId, setPartnerId] = useState(initialData.partners[0]?.id ?? "");
  const [canSeeFinancials, setCanSeeFinancials] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function refresh(): Promise<void> {
    const next = await apiGet<PeopleOptions>("/api/people");
    setData(next);
    router.refresh();
  }

  async function handleCreate(event: FormEvent): Promise<void> {
    event.preventDefault();
    setSaving(true);
    try {
      const selectedSite = data.sites.find((s) => s.id === siteId);
      const payload =
        role === "field"
          ? { role, name, email, password, siteId, projectId: selectedSite?.projectId ?? "" }
          : role === "donor"
            ? { role, name, email, password, partnerId, canSeeFinancials }
            : { role, name, email, password };
      await apiPost("/api/people", payload);
      setName("");
      setEmail("");
      setPassword("");
      setShowCreate(false);
      toast.success("Account created");
      await refresh();
    } catch (e) {
      toast.error("Could not create account", e instanceof Error ? e.message : "Check the form fields.");
    } finally {
      setSaving(false);
    }
  }

  async function changeRole(userId: string, nextRole: StaffRole): Promise<void> {
    setBusyId(userId);
    try {
      await apiPatch(`/api/people/${userId}/role`, { role: nextRole });
      toast.success("Role updated");
      await refresh();
    } catch (e) {
      toast.error("Could not update role", e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleStatus(userId: string, disabledAt: string | null): Promise<void> {
    setBusyId(userId);
    try {
      if (disabledAt) {
        await apiPost(`/api/people/${userId}/enable`, {});
        toast.success("Account enabled");
      } else {
        await apiPost(`/api/people/${userId}/disable`, { reason: "Disabled by administrator" });
        toast.success("Account disabled");
      }
      await refresh();
    } catch (e) {
      toast.error("Status change failed", e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusyId(null);
    }
  }

  async function revokeContact(contactId: string): Promise<void> {
    setBusyId(contactId);
    try {
      await apiPost(`/api/people/contacts/${contactId}/revoke`, {});
      toast.success("Funder contact access revoked");
      await refresh();
    } catch (e) {
      toast.error("Revoke failed", e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="USER MANAGEMENT"
        title="People"
        description="Provision staff, site-scoped field coordinators, and funder contacts."
        actions={
          <Button onClick={() => setShowCreate((v) => !v)}>
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            Add person
          </Button>
        }
      />

      {showCreate ? (
        <Card className="border-brand/40">
          <CardHeader>
            <CardTitle>Create account</CardTitle>
            <CardDescription>Public self-registration is disabled; only admins create accounts.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="person-role">Role</Label>
                <select
                  id="person-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as Role)}
                  className="flex h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink"
                >
                  {(Object.keys(ROLE_NAMES) as Role[]).map((r) => (
                    <option key={r} value={r}>
                      {ROLE_NAMES[r]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="person-name">Full name</Label>
                <Input id="person-name" required value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="person-email">Email</Label>
                <Input id="person-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="person-pass">Initial password</Label>
                <Input id="person-pass" type="password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>

              {role === "field" ? (
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="person-site">Assigned site</Label>
                  <select
                    id="person-site"
                    value={siteId}
                    onChange={(e) => setSiteId(e.target.value)}
                    className="flex h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink"
                  >
                    {data.sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.projectName} — {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              {role === "donor" ? (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="person-partner">Funding partner</Label>
                    <select
                      id="person-partner"
                      value={partnerId}
                      onChange={(e) => setPartnerId(e.target.value)}
                      className="flex h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink"
                    >
                      {data.partners.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <label className="flex items-center gap-2 self-end pb-2 text-sm text-ink-2">
                    <input
                      type="checkbox"
                      checked={canSeeFinancials}
                      onChange={(e) => setCanSeeFinancials(e.target.checked)}
                    />
                    Allow financial figures
                  </label>
                </>
              ) : null}

              <div className="flex justify-end gap-2 sm:col-span-2">
                <Button type="button" variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
                <Button type="submit" disabled={saving}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {saving ? "Creating…" : "Create account"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Staff accounts ({data.staff.length})</CardTitle>
          <CardDescription>Disabling a user revokes their active session immediately.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs text-ink-3">
                <th className="py-2 pr-4">Person</th>
                <th className="py-2 pr-4">Role</th>
                <th className="py-2 pr-4">Projects</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.staff.map((s) => (
                <tr key={s.id}>
                  <td className="py-3 pr-4">
                    <p className="font-medium text-ink">{s.name}</p>
                    <p className="text-xs text-ink-3">{s.email}</p>
                  </td>
                  <td className="py-3 pr-4">
                    <select
                      aria-label={`Role for ${s.name}`}
                      value={s.role}
                      disabled={s.id === currentUserId || busyId === s.id}
                      onChange={(e) => void changeRole(s.id, e.target.value as StaffRole)}
                      className="h-8 rounded-md border border-line bg-surface px-2 text-xs text-ink"
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_NAMES[r]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="figures py-3 pr-4">{s.projectCount}</td>
                  <td className="py-3 pr-4">
                    <Badge variant={s.disabledAt ? "danger" : "success"}>
                      {s.disabledAt ? "Disabled" : "Active"}
                    </Badge>
                  </td>
                  <td className="py-3">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={s.id === currentUserId || busyId === s.id}
                      onClick={() => void toggleStatus(s.id, s.disabledAt)}
                    >
                      {s.disabledAt ? <UserCheck className="h-3.5 w-3.5" aria-hidden="true" /> : <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />}
                      {s.disabledAt ? "Enable" : "Disable"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Field coordinators &amp; funder contacts ({data.people.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs text-ink-3">
                <th className="py-2 pr-4">Person</th>
                <th className="py-2 pr-4">Role</th>
                <th className="py-2 pr-4">Scope</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.people.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 pr-4">
                    <p className="font-medium text-ink">{p.name}</p>
                    <p className="text-xs text-ink-3">{p.email}</p>
                  </td>
                  <td className="py-3 pr-4">{ROLE_NAMES[p.role]}</td>
                  <td className="py-3 pr-4 text-ink-2">{p.scope}</td>
                  <td className="py-3">
                    {p.contactId ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busyId === p.contactId}
                        onClick={() => void revokeContact(p.contactId!)}
                      >
                        Revoke access
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busyId === p.id}
                        onClick={() => void toggleStatus(p.id, p.disabledAt ?? null)}
                      >
                        {p.disabledAt ? "Enable" : "Disable"}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
