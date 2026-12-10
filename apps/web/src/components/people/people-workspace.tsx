"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus, Search, ShieldOff, UserCheck, UserPlus } from "lucide-react";
import {
  ROLES,
  encodeCursor,
  type PeopleDirectoryResponse,
  type PeopleKind,
  type PeopleOptions,
  type PeopleStatus,
  type Role,
  type StaffRole,
} from "@nirman/shared";
import { apiGet, apiPatch, apiPost } from "@/lib/api-client";
import { ROLE_NAMES } from "@/components/layout/nav-items";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 25;

const KIND_TABS: { key: PeopleKind; label: string }[] = [
  { key: "staff", label: "Staff" },
  { key: "field", label: "Field coordinators" },
  { key: "donor", label: "Funder contacts" },
];

const STATUS_FILTERS: { key: PeopleStatus; label: string }[] = [
  { key: "all", label: "All" },
  { key: "active", label: "Active" },
  { key: "disabled", label: "Disabled" },
];

export function PeopleWorkspace({
  currentUserId,
  initialData,
  initialDirectory,
}: {
  currentUserId: string;
  initialData: PeopleOptions;
  initialDirectory: PeopleDirectoryResponse;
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

  const [directory, setDirectory] = useState(initialDirectory);
  const [kind, setKind] = useState<PeopleKind>("staff");
  const [status, setStatus] = useState<PeopleStatus>("all");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const firstRender = useRef(true);

  async function loadDirectory(): Promise<void> {
    setLoading(true);
    try {
      const params = new URLSearchParams({ kind, status, limit: String(PAGE_SIZE) });
      if (query) params.set("q", query);
      if (page > 1) params.set("cursor", encodeCursor((page - 1) * PAGE_SIZE));
      setDirectory(await apiGet<PeopleDirectoryResponse>(`/api/people/directory?${params.toString()}`));
    } catch (e) {
      toast.error("Could not load people", e instanceof Error ? e.message : "Try again.");
    } finally {
      setLoading(false);
    }
  }

  // The first page arrives with the page itself; fetch again only when the list, filter or page changes.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    void loadDirectory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, status, query, page]);

  function changeList(update: () => void): void {
    update();
    setPage(1);
  }

  async function refresh(): Promise<void> {
    const [next] = await Promise.all([apiGet<PeopleOptions>("/api/people"), loadDirectory()]);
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

      <Card className="overflow-hidden">
        <CardHeader className="space-y-3">
          <div role="tablist" aria-label="Account lists" className="flex flex-wrap gap-1 border-b border-line">
            {KIND_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={kind === tab.key}
                onClick={() => changeList(() => setKind(tab.key))}
                className={cn(
                  "-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors",
                  kind === tab.key ? "border-brand text-brand-ink" : "border-transparent text-ink-3 hover:text-ink"
                )}
              >
                {tab.label}
                <span className="figures ml-1.5 rounded-full bg-surface-2 px-1.5 text-xs text-ink-3">{directory.counts[tab.key]}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                changeList(() => setQuery(search.trim()));
              }}
              className="relative w-full sm:w-72"
            >
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or email, press Enter"
                className="h-9 pl-9"
                aria-label="Search people"
              />
            </form>
            <div className="inline-flex rounded-md border border-line bg-surface-2 p-0.5 text-xs font-medium">
              {STATUS_FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => changeList(() => setStatus(f.key))}
                  className={cn(
                    "rounded px-2.5 py-1 transition-colors",
                    status === f.key ? "bg-surface text-ink shadow-2xs" : "text-ink-3 hover:text-ink"
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          {kind === "staff" ? (
            <CardDescription>Disabling a user revokes their active session immediately.</CardDescription>
          ) : null}
        </CardHeader>
        <CardContent className={cn("overflow-x-auto", loading && "opacity-60")}>
          {directory.rows.length === 0 ? (
            <p className="py-8 text-center text-sm text-ink-3">No one matches.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-ink-3">
                  <th className="py-2 pr-4">Person</th>
                  <th className="py-2 pr-4">Role</th>
                  <th className="py-2 pr-4">{kind === "staff" ? "Projects" : "Scope"}</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {directory.rows.map((p) => (
                  <tr key={`${p.id}-${p.contactId ?? p.scope ?? ""}`}>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-ink">{p.name}</p>
                      <p className="text-xs text-ink-3">{p.email}</p>
                    </td>
                    <td className="py-3 pr-4">
                      {kind === "staff" ? (
                        <select
                          aria-label={`Role for ${p.name}`}
                          value={p.role}
                          disabled={p.id === currentUserId || busyId === p.id}
                          onChange={(e) => void changeRole(p.id, e.target.value as StaffRole)}
                          className="h-8 rounded-md border border-line bg-surface px-2 text-xs text-ink"
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_NAMES[r]}
                            </option>
                          ))}
                        </select>
                      ) : (
                        ROLE_NAMES[p.role]
                      )}
                    </td>
                    <td className={cn("py-3 pr-4", kind === "staff" ? "figures" : "text-ink-2")}>
                      {kind === "staff" ? (
                        p.projectCount === 0 && p.role !== "admin" ? (
                          <span className="text-warn-ink">0 · not on any project</span>
                        ) : (
                          p.projectCount
                        )
                      ) : (
                        p.scope
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge variant={p.disabledAt ? "danger" : "success"}>{p.disabledAt ? "Disabled" : "Active"}</Badge>
                    </td>
                    <td className="py-3">
                      {p.contactId ? (
                        <Button size="sm" variant="outline" disabled={busyId === p.contactId} onClick={() => void revokeContact(p.contactId!)}>
                          Revoke access
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={p.id === currentUserId || busyId === p.id}
                          onClick={() => void toggleStatus(p.id, p.disabledAt)}
                        >
                          {p.disabledAt ? <UserCheck className="h-3.5 w-3.5" aria-hidden="true" /> : <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />}
                          {p.disabledAt ? "Enable" : "Disable"}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
        <Pagination page={page} pageSize={PAGE_SIZE} total={directory.page.total} onPageChange={setPage} disabled={loading} noun="people" />
      </Card>
    </div>
  );
}
