"use client";

import { useCallback, useEffect, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  CheckCircle2,
  Eye,
  Plus,
  RotateCcw,
  ScrollText,
  ShieldAlert,
  Tag,
  UserPlus,
  Users,
} from "lucide-react";
import {
  ROLE_LABELS,
  formatDate,
  type AuditLogEntry,
  type AuditLogResponse,
  type ExpenseCategoryRow,
  type PeopleOptions,
  type ReportKindRow,
  type Role,
  type StaffRole,
} from "@nirman/shared";
import { apiGet, apiPatch, apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { TBody, TD, TH, THead, TR, Table, numeric } from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

const ADMIN_TABS = [
  { id: "people", label: "People & Access", icon: Users },
  { id: "catalog", label: "Catalog Masters", icon: Tag },
  { id: "audit", label: "Immutable Audit Log", icon: ScrollText },
] as const;
type AdminTab = (typeof ADMIN_TABS)[number]["id"];

export function AdminConsole({
  initialPeople,
  initialCategories,
  initialKinds,
  currentUserId,
}: {
  initialPeople: PeopleOptions;
  initialCategories: ExpenseCategoryRow[];
  initialKinds: ReportKindRow[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<AdminTab>("people");

  // People state
  const [peopleData, setPeopleData] = useState<PeopleOptions>(initialPeople);
  const [createOpen, setCreateOpen] = useState(false);
  const [newRole, setNewRole] = useState<Role>("ops");
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newSiteId, setNewSiteId] = useState("");
  const [newPartnerId, setNewPartnerId] = useState("");
  const [canSeeFinancials, setCanSeeFinancials] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const [userError, setUserError] = useState<string | null>(null);

  const [disableTargetId, setDisableTargetId] = useState<string | null>(null);
  const [disableReason, setDisableReason] = useState("");
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  // Catalog state
  const [categories, setCategories] = useState<ExpenseCategoryRow[]>(initialCategories);
  const [kinds, setKinds] = useState<ReportKindRow[]>(initialKinds);
  const [catName, setCatName] = useState("");
  const [kindLabel, setKindLabel] = useState("");
  const [catalogBusy, setCatalogBusy] = useState(false);

  // Audit log state
  const [auditEntries, setAuditEntries] = useState<AuditLogEntry[]>([]);
  const [auditCursor, setAuditCursor] = useState<string | null>(null);
  const [auditLoaded, setAuditLoaded] = useState(false);
  const [auditLoading, setAuditLoading] = useState(false);
  const [filterEntity, setFilterEntity] = useState("");
  const [filterAction, setFilterAction] = useState("");
  const [inspectedEntry, setInspectedEntry] = useState<AuditLogEntry | null>(null);

  async function refreshPeople(): Promise<void> {
    const res = await apiGet<PeopleOptions>("/api/people");
    setPeopleData(res);
    router.refresh();
  }

  async function refreshCatalog(): Promise<void> {
    const [catRes, kindRes] = await Promise.all([
      apiGet<{ categories: ExpenseCategoryRow[] }>("/api/catalog/expense-categories?includeArchived=true"),
      apiGet<{ kinds: ReportKindRow[] }>("/api/catalog/report-kinds?includeArchived=true"),
    ]);
    setCategories(catRes.categories);
    setKinds(kindRes.kinds);
  }

  const loadAudit = useCallback(async (cursor?: string | null, append = false): Promise<void> => {
    setAuditLoading(true);
    try {
      const qs = new URLSearchParams({ limit: "30" });
      if (filterEntity.trim()) qs.set("entityType", filterEntity.trim());
      if (filterAction.trim()) qs.set("action", filterAction.trim());
      if (cursor) qs.set("cursor", cursor);
      const res = await apiGet<AuditLogResponse>(`/api/audit?${qs.toString()}`);
      setAuditEntries((prev) => (append ? [...prev, ...res.entries] : res.entries));
      setAuditCursor(res.nextCursor);
      setAuditLoaded(true);
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : "Could not load audit trail.");
    } finally {
      setAuditLoading(false);
    }
  }, [filterEntity, filterAction]);

  useEffect(() => {
    if (tab === "audit" && !auditLoaded) {
      void loadAudit(null, false);
    }
  }, [tab, auditLoaded, loadAudit]);

  async function createPerson(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setUserError(null);
    setCreatingUser(true);
    try {
      let body: Record<string, unknown> = {
        role: newRole,
        name: newName.trim(),
        email: newEmail.trim(),
        password: newPassword,
      };
      if (newRole === "field") {
        const site = peopleData.sites.find((s) => s.id === newSiteId);
        if (!site) {
          setUserError("Choose a project site for this field coordinator.");
          setCreatingUser(false);
          return;
        }
        body = { ...body, projectId: site.projectId, siteId: site.id };
      } else if (newRole === "donor") {
        if (!newPartnerId) {
          setUserError("Choose a CSR partner for this funder contact.");
          setCreatingUser(false);
          return;
        }
        body = { ...body, partnerId: newPartnerId, canSeeFinancials };
      }

      await apiPost("/api/people", body);
      toast.success(`Account created for ${newName.trim()}.`);
      setCreateOpen(false);
      setNewName("");
      setNewEmail("");
      setNewPassword("");
      setNewSiteId("");
      setNewPartnerId("");
      setCanSeeFinancials(false);
      await refreshPeople();
    } catch (err) {
      setUserError(err instanceof ApiRequestError ? err.message : "Could not create user.");
    } finally {
      setCreatingUser(false);
    }
  }

  async function changeStaffRole(userId: string, role: StaffRole): Promise<void> {
    setBusyUserId(userId);
    try {
      await apiPatch(`/api/people/${userId}/role`, { role });
      toast.success(`Role updated to ${ROLE_LABELS[role]}.`);
      await refreshPeople();
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : "Could not update role.");
    } finally {
      setBusyUserId(null);
    }
  }

  async function disableUser(userId: string): Promise<void> {
    if (!disableReason.trim()) return;
    setBusyUserId(userId);
    try {
      await apiPost(`/api/people/${userId}/disable`, { reason: disableReason.trim() });
      toast.success("Account suspended.");
      setDisableTargetId(null);
      setDisableReason("");
      await refreshPeople();
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : "Could not disable account.");
    } finally {
      setBusyUserId(null);
    }
  }

  async function enableUser(userId: string): Promise<void> {
    setBusyUserId(userId);
    try {
      await apiPost(`/api/people/${userId}/enable`, {});
      toast.success("Account re-enabled.");
      await refreshPeople();
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : "Could not re-enable account.");
    } finally {
      setBusyUserId(null);
    }
  }

  async function revokeContact(contactId: string, name: string): Promise<void> {
    setBusyUserId(contactId);
    try {
      await apiPost(`/api/people/contacts/${contactId}/revoke`, {});
      toast.success(`Portal access revoked for ${name}.`);
      await refreshPeople();
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : "Could not revoke access.");
    } finally {
      setBusyUserId(null);
    }
  }

  async function addCategory(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    if (!catName.trim()) return;
    setCatalogBusy(true);
    try {
      await apiPost("/api/catalog/expense-categories", { name: catName.trim() });
      toast.success("Expense category added.");
      setCatName("");
      await refreshCatalog();
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : "Could not add category.");
    } finally {
      setCatalogBusy(false);
    }
  }

  async function toggleCategory(row: ExpenseCategoryRow): Promise<void> {
    try {
      const action = row.archivedAt ? "restore" : "archive";
      await apiPost(`/api/catalog/expense-categories/${row.id}/${action}`, {});
      toast.success(`${row.name} ${row.archivedAt ? "restored" : "archived"}.`);
      await refreshCatalog();
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : "Could not update category.");
    }
  }

  async function addKind(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    if (!kindLabel.trim()) return;
    setCatalogBusy(true);
    try {
      await apiPost("/api/catalog/report-kinds", { label: kindLabel.trim() });
      toast.success("Report kind added.");
      setKindLabel("");
      await refreshCatalog();
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : "Could not add report kind.");
    } finally {
      setCatalogBusy(false);
    }
  }

  async function toggleKind(row: ReportKindRow): Promise<void> {
    try {
      const action = row.archivedAt ? "restore" : "archive";
      await apiPost(`/api/catalog/report-kinds/${row.id}/${action}`, {});
      toast.success(`${row.label} ${row.archivedAt ? "restored" : "archived"}.`);
      await refreshCatalog();
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : "Could not update report kind.");
    }
  }

  function navigateTabs(event: KeyboardEvent<HTMLButtonElement>, index: number): void {
    const count = ADMIN_TABS.length;
    let nextIndex: number;
    switch (event.key) {
      case "ArrowRight": nextIndex = (index + 1) % count; break;
      case "ArrowLeft": nextIndex = (index + count - 1) % count; break;
      case "Home": nextIndex = 0; break;
      case "End": nextIndex = count - 1; break;
      default: return;
    }
    event.preventDefault();
    const nextTab = ADMIN_TABS[nextIndex]!;
    setTab(nextTab.id);
    document.getElementById(`admin-tab-${nextTab.id}`)?.focus();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Administration sections" className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-white p-1">
          {ADMIN_TABS.map((t, index) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`admin-tab-${t.id}`}
                aria-controls={`admin-panel-${t.id}`}
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                onClick={() => setTab(t.id)}
                onKeyDown={(event) => navigateTabs(event, index)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                  active ? "bg-indigo-600 text-white shadow-xs" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {t.label}
              </button>
            );
          })}
        </div>

        {tab === "people" ? (
          <Button type="button" onClick={() => setCreateOpen(true)}>
            <UserPlus aria-hidden="true" /> Provision user
          </Button>
        ) : null}
      </div>

      <div>
        <div role="tabpanel" id="admin-panel-people" aria-labelledby="admin-tab-people" hidden={tab !== "people"} className="space-y-6">
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>Nirmaan core staff ({peopleData.staff.length})</CardTitle>
              <CardDescription>
                Manage staff roles, project assignments, or suspend accounts immediately (sessions revoked on disable).
              </CardDescription>
            </CardHeader>
            <Table caption="Nirmaan staff directory">
              <THead>
                <tr>
                  <TH>Person</TH>
                  <TH>Role</TH>
                  <TH className={numeric}>Projects</TH>
                  <TH>Status</TH>
                  <TH className="text-right">Access control</TH>
                </tr>
              </THead>
              <TBody>
                {peopleData.staff.map((member) => {
                  const isSelf = member.id === currentUserId;
                  return (
                    <TR key={member.id}>
                      <TD>
                        <p className="font-medium text-slate-900">
                          {member.name} {isSelf ? <span className="text-xs text-slate-500">(you)</span> : null}
                        </p>
                        <p className="text-xs text-slate-500">{member.email}</p>
                        {member.disabledReason ? (
                          <p className="mt-0.5 text-xs text-red-700">Reason: {member.disabledReason}</p>
                        ) : null}
                      </TD>
                      <TD>
                        <NativeSelect
                          aria-label={`Role for ${member.name}`}
                          value={member.role}
                          disabled={isSelf || busyUserId === member.id}
                          onChange={(e) => void changeStaffRole(member.id, e.target.value as StaffRole)}
                          className="h-9 max-w-[13rem]"
                        >
                          <option value="admin">Admin</option>
                          <option value="partnership">Partnership manager</option>
                          <option value="ops">Operations manager</option>
                        </NativeSelect>
                      </TD>
                      <TD className={numeric}>{member.projectCount}</TD>
                      <TD>
                        {member.disabledAt ? (
                          <Badge variant="danger">Suspended</Badge>
                        ) : (
                          <Badge variant="success">Active</Badge>
                        )}
                      </TD>
                      <TD className="text-right">
                        {isSelf ? (
                          <span className="text-xs text-slate-500">Protected</span>
                        ) : member.disabledAt ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            loading={busyUserId === member.id}
                            onClick={() => void enableUser(member.id)}
                          >
                            <CheckCircle2 aria-hidden="true" /> Re-enable
                          </Button>
                        ) : disableTargetId === member.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <Input
                              value={disableReason}
                              onChange={(e) => setDisableReason(e.target.value)}
                              placeholder="Reason (e.g., Role transition)"
                              aria-label={`Reason to disable ${member.name}`}
                              className="w-48"
                            />
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              loading={busyUserId === member.id}
                              onClick={() => void disableUser(member.id)}
                            >
                              Suspend
                            </Button>
                            <Button type="button" size="sm" variant="ghost" onClick={() => setDisableTargetId(null)}>
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setDisableTargetId(member.id);
                              setDisableReason("");
                            }}
                          >
                            <ShieldAlert aria-hidden="true" /> Disable
                          </Button>
                        )}
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>Field coordinators & donor portal contacts ({peopleData.people.length})</CardTitle>
              <CardDescription>Scoped strictly to one site or their partner&apos;s issued reports.</CardDescription>
            </CardHeader>
            {peopleData.people.length === 0 ? (
              <CardContent>
                <p className="text-sm text-slate-500">No field coordinators or funder contacts provisioned yet.</p>
              </CardContent>
            ) : (
              <Table caption="Field coordinators and funder contacts">
                <THead>
                  <tr>
                    <TH>Person</TH>
                    <TH>Role</TH>
                    <TH>Scope</TH>
                    <TH>Status</TH>
                    <TH className="text-right">Action</TH>
                  </tr>
                </THead>
                <TBody>
                  {peopleData.people.map((person) => (
                    <TR key={`${person.id}-${person.contactId ?? person.role}`}>
                      <TD>
                        <p className="font-medium text-slate-900">{person.name}</p>
                        <p className="text-xs text-slate-500">{person.email}</p>
                      </TD>
                      <TD>
                        <Badge variant={person.role === "donor" ? "default" : "outline"}>
                          {ROLE_LABELS[person.role]}
                        </Badge>
                      </TD>
                      <TD className="text-xs text-slate-600">{person.scope}</TD>
                      <TD>
                        {person.disabledAt ? (
                          <Badge variant="danger">Revoked / Suspended</Badge>
                        ) : (
                          <Badge variant="success">Active</Badge>
                        )}
                      </TD>
                      <TD className="text-right">
                        {person.role === "donor" && person.contactId && !person.disabledAt ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            loading={busyUserId === person.contactId}
                            onClick={() => void revokeContact(person.contactId!, person.name)}
                          >
                            Revoke portal access
                          </Button>
                        ) : person.disabledAt ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            loading={busyUserId === person.id}
                            onClick={() => void enableUser(person.id)}
                          >
                            Re-enable
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setDisableTargetId(person.id);
                              setDisableReason("Site assignment ended");
                            }}
                          >
                            Suspend
                          </Button>
                        )}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
          </Card>
        </div>

        <div role="tabpanel" id="admin-panel-catalog" aria-labelledby="admin-tab-catalog" hidden={tab !== "catalog"} className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Expense categories</CardTitle>
              <CardDescription>Archived categories stay intact on historical spending rows.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={addCategory} className="flex gap-2">
                <Input
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="New expense category..."
                  aria-label="New expense category"
                  maxLength={60}
                />
                <Button type="submit" size="sm" loading={catalogBusy}>
                  <Plus aria-hidden="true" /> Add
                </Button>
              </form>
              <ul className="divide-y divide-slate-100 text-sm">
                {categories.map((cat) => (
                  <li key={cat.id} className="flex items-center justify-between py-2.5">
                    <span className={cat.archivedAt ? "text-slate-500 line-through" : "font-medium text-slate-900"}>
                      {cat.name}
                    </span>
                    <Button type="button" size="sm" variant="ghost" onClick={() => void toggleCategory(cat)}>
                      {cat.archivedAt ? (
                        <>
                          <RotateCcw aria-hidden="true" /> Restore
                        </>
                      ) : (
                        <>
                          <Archive aria-hidden="true" /> Archive
                        </>
                      )}
                    </Button>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Donor report kinds</CardTitle>
              <CardDescription>Used when scheduling funder report due dates.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={addKind} className="flex gap-2">
                <Input
                  value={kindLabel}
                  onChange={(e) => setKindLabel(e.target.value)}
                  placeholder="e.g., Utilisation certificate"
                  aria-label="New report kind"
                  maxLength={80}
                />
                <Button type="submit" size="sm" loading={catalogBusy}>
                  <Plus aria-hidden="true" /> Add
                </Button>
              </form>
              <ul className="divide-y divide-slate-100 text-sm">
                {kinds.map((kind) => (
                  <li key={kind.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <span className={kind.archivedAt ? "text-slate-500 line-through" : "font-medium text-slate-900"}>
                        {kind.label}
                      </span>
                      <span className="ml-2 font-mono text-xs text-slate-500">{kind.key}</span>
                    </div>
                    <Button type="button" size="sm" variant="ghost" onClick={() => void toggleKind(kind)}>
                      {kind.archivedAt ? (
                        <>
                          <RotateCcw aria-hidden="true" /> Restore
                        </>
                      ) : (
                        <>
                          <Archive aria-hidden="true" /> Archive
                        </>
                      )}
                    </Button>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>

        <Card role="tabpanel" id="admin-panel-audit" aria-labelledby="admin-tab-audit" hidden={tab !== "audit"} className="overflow-hidden">
          <CardHeader>
            <CardTitle>Governance audit log</CardTitle>
            <CardDescription>Append-only cryptographic record of role changes, reviews, grants, and disbursements.</CardDescription>
          </CardHeader>
          <CardContent className="border-b border-slate-200 bg-slate-50/60">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadAudit(null, false);
              }}
              className="flex flex-wrap items-end gap-3"
            >
              <div className="space-y-1">
                <Label htmlFor="audit-entity">Entity type</Label>
                <Input
                  id="audit-entity"
                  value={filterEntity}
                  onChange={(e) => setFilterEntity(e.target.value)}
                  placeholder="e.g., project, user, report_due"
                  className="w-48"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="audit-action">Action</Label>
                <Input
                  id="audit-action"
                  value={filterAction}
                  onChange={(e) => setFilterAction(e.target.value)}
                  placeholder="e.g., create, approve, disable"
                  className="w-44"
                />
              </div>
              <Button type="submit" size="sm" variant="outline" loading={auditLoading}>
                Apply filters
              </Button>
            </form>
          </CardContent>
          {auditEntries.length === 0 ? (
            <CardContent>
              <p className="text-sm text-slate-500">
                {auditLoading ? "Loading audit trail..." : "No audit events match the selected filters."}
              </p>
            </CardContent>
          ) : (
            <>
              <Table caption="Governance audit trail" density="compact">
                <THead>
                  <tr>
                    <TH>Timestamp</TH>
                    <TH>Actor</TH>
                    <TH>Entity</TH>
                    <TH>Action</TH>
                    <TH className="text-right">Snapshot</TH>
                  </tr>
                </THead>
                <TBody>
                  {auditEntries.map((entry) => (
                    <TR key={entry.id}>
                      <TD className="text-xs text-slate-500 tabular-nums">{formatDate(entry.createdAt)}</TD>
                      <TD>
                        <p className="text-xs font-medium text-slate-900">{entry.actorName ?? "System"}</p>
                        {entry.actorRole ? <p className="text-xs text-slate-500">{ROLE_LABELS[entry.actorRole]}</p> : null}
                      </TD>
                      <TD className="font-mono text-xs text-slate-700">
                        {entry.entityType} · {entry.entityId.slice(0, 10)}
                      </TD>
                      <TD>
                        <Badge variant="outline">{entry.action}</Badge>
                      </TD>
                      <TD className="text-right">
                        <Button type="button" size="sm" variant="ghost" onClick={() => setInspectedEntry(entry)}>
                          <Eye aria-hidden="true" /> Inspect diff
                        </Button>
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
              {auditCursor ? (
                <CardContent className="border-t border-slate-200 flex justify-center py-3">
                  <Button type="button" size="sm" variant="outline" loading={auditLoading} onClick={() => void loadAudit(auditCursor, true)}>
                    Load older entries
                  </Button>
                </CardContent>
              ) : null}
            </>
          )}
        </Card>
      </div>

      <Drawer open={createOpen} onOpenChange={setCreateOpen}>
        <DrawerContent
          title="Provision user account"
          description="Staff, site-scoped field coordinators, and donor contacts each receive tailored workspace access."
        >
        <form onSubmit={createPerson} className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="new-role">Role</Label>
            <NativeSelect id="new-role" value={newRole} onChange={(e) => setNewRole(e.target.value as Role)}>
              <option value="ops">Operations manager</option>
              <option value="partnership">Partnership manager</option>
              <option value="admin">Admin</option>
              <option value="field">Field coordinator (site-scoped)</option>
              <option value="donor">Funder contact (donor portal)</option>
            </NativeSelect>
          </div>
          <div className="space-y-1">
            <Label htmlFor="new-name">Full name</Label>
            <Input id="new-name" value={newName} onChange={(e) => setNewName(e.target.value)} required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="new-email">Work email</Label>
            <Input id="new-email" type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="new-pw">Temporary password (min 8 characters)</Label>
            <Input id="new-pw" type="password" minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
          </div>

          {newRole === "field" ? (
            <div className="space-y-1">
              <Label htmlFor="new-site">Assigned project site</Label>
              <NativeSelect id="new-site" value={newSiteId} onChange={(e) => setNewSiteId(e.target.value)} required>
                <option value="">Choose site...</option>
                {peopleData.sites.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} — {s.projectName}</option>
                ))}
              </NativeSelect>
            </div>
          ) : null}

          {newRole === "donor" ? (
            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <div className="space-y-1">
                <Label htmlFor="new-partner">CSR partner</Label>
                <NativeSelect id="new-partner" value={newPartnerId} onChange={(e) => setNewPartnerId(e.target.value)} required>
                  <option value="">Choose partner...</option>
                  {peopleData.partners.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </NativeSelect>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={canSeeFinancials}
                  onChange={(e) => setCanSeeFinancials(e.target.checked)}
                />
                Allow this contact to view project financial totals & disbursements
              </label>
            </div>
          ) : null}

          {userError ? <p role="alert" className="text-xs text-red-700">{userError}</p> : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" loading={creatingUser}>Create account</Button>
          </div>
        </form>
        </DrawerContent>
      </Drawer>

      <Drawer open={inspectedEntry !== null} onOpenChange={(open) => { if (!open) setInspectedEntry(null); }}>
        <DrawerContent
          title={inspectedEntry ? `Audit: ${inspectedEntry.entityType} · ${inspectedEntry.action}` : "Audit detail"}
          description={inspectedEntry ? `${inspectedEntry.actorName ?? "System"} · ${formatDate(inspectedEntry.createdAt)}` : undefined}
        >
        {inspectedEntry ? (
          <div className="space-y-4 text-xs">
            <dl className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div>
                <dt className="text-slate-500">Entity ID</dt>
                <dd className="font-mono text-slate-900">{inspectedEntry.entityId}</dd>
              </div>
              <div>
                <dt className="text-slate-500">IP address</dt>
                <dd className="font-mono text-slate-900">{inspectedEntry.ipAddress ?? "—"}</dd>
              </div>
            </dl>
            <div>
              <p className="mb-1 font-semibold text-slate-700">Before</p>
              <pre tabIndex={0} aria-label="Before changes" className="max-h-56 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-700">
                {JSON.stringify(inspectedEntry.beforeJson, null, 2) ?? "null"}
              </pre>
            </div>
            <div>
              <p className="mb-1 font-semibold text-slate-700">After</p>
              <pre tabIndex={0} aria-label="After changes" className="max-h-56 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900">
                {JSON.stringify(inspectedEntry.afterJson, null, 2) ?? "null"}
              </pre>
            </div>
          </div>
        ) : null}
        </DrawerContent>
      </Drawer>
    </div>
  );
}
