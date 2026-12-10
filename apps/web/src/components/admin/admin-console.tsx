"use client";

import { useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  Plus,
  RotateCcw,
  ScrollText,
  Tag,
  UserPlus,
  Users,
} from "lucide-react";
import {
  type ExpenseCategoryRow,
  type PeopleOptions,
  type ReportKindRow,
  type Role,
} from "@nirman/shared";
import { apiGet, apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { AuditPanel } from "./audit-panel";
import { PeopleDirectory, type PersonAction } from "./people-directory";
import { PersonActionDrawer } from "./person-action-drawer";

const ADMIN_TABS = [
  { id: "people", label: "People", icon: Users },
  { id: "catalog", label: "Catalog", icon: Tag },
  { id: "audit", label: "Audit", icon: ScrollText },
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

  const [personAction, setPersonAction] = useState<PersonAction | null>(null);
  const [auditOpened, setAuditOpened] = useState(false);

  function selectTab(value: AdminTab) {
    setTab(value);
    if (value === "audit") setAuditOpened(true);
  }

  // Catalog state
  const [categories, setCategories] = useState<ExpenseCategoryRow[]>(initialCategories);
  const [kinds, setKinds] = useState<ReportKindRow[]>(initialKinds);
  const [catName, setCatName] = useState("");
  const [kindLabel, setKindLabel] = useState("");
  const [catalogBusy, setCatalogBusy] = useState(false);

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
    setCatalogBusy(true);
    try {
      const action = row.archivedAt ? "restore" : "archive";
      await apiPost(`/api/catalog/expense-categories/${row.id}/${action}`, {});
      toast.success(`${row.name} ${row.archivedAt ? "restored" : "archived"}.`);
      await refreshCatalog();
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : "Could not update category.");
    } finally {
      setCatalogBusy(false);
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
    setCatalogBusy(true);
    try {
      const action = row.archivedAt ? "restore" : "archive";
      await apiPost(`/api/catalog/report-kinds/${row.id}/${action}`, {});
      toast.success(`${row.label} ${row.archivedAt ? "restored" : "archived"}.`);
      await refreshCatalog();
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : "Could not update report kind.");
    } finally {
      setCatalogBusy(false);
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
    selectTab(nextTab.id);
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
                onClick={() => selectTab(t.id)}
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
            <UserPlus aria-hidden="true" /> Invite person
          </Button>
        ) : null}
      </div>

      <div>
        <div role="tabpanel" id="admin-panel-people" aria-labelledby="admin-tab-people" hidden={tab !== "people"} className="space-y-6">
          <PeopleDirectory data={peopleData} currentUserId={currentUserId} onAction={setPersonAction} />
        </div>

        <div role="tabpanel" id="admin-panel-catalog" aria-labelledby="admin-tab-catalog" hidden={tab !== "catalog"} className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Expense categories</CardTitle>
              <CardDescription>Choose the categories people can use when recording spending.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={addCategory} className="flex gap-2">
                <Input
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  required
                  className="placeholder:text-slate-600"
                  placeholder="New expense category…"
                  aria-label="New expense category"
                  maxLength={60}
                />
                <Button type="submit" size="sm" loading={catalogBusy}>
                  <Plus aria-hidden="true" /> Add
                </Button>
              </form>
              <ul className="divide-y divide-slate-200 text-sm">
                {categories.map((cat) => (
                  <li key={cat.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span className={cat.archivedAt ? "text-slate-500 line-through" : "font-medium text-slate-900"}>
                      {cat.name}
                    </span>
                    {cat.archivedAt ? <Badge variant="secondary">Archived</Badge> : null}
                    <Button type="button" size="sm" variant="ghost" disabled={catalogBusy} aria-label={`${cat.archivedAt ? "Restore" : "Archive"} ${cat.name}`} onClick={() => void toggleCategory(cat)}>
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
              <CardDescription>Choose the report types people can select when scheduling funder reports.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={addKind} className="flex gap-2">
                <Input
                  value={kindLabel}
                  onChange={(e) => setKindLabel(e.target.value)}
                  required
                  className="placeholder:text-slate-600"
                  placeholder="e.g., Utilisation certificate"
                  aria-label="New report kind"
                  maxLength={80}
                />
                <Button type="submit" size="sm" loading={catalogBusy}>
                  <Plus aria-hidden="true" /> Add
                </Button>
              </form>
              <ul className="divide-y divide-slate-200 text-sm">
                {kinds.map((kind) => (
                  <li key={kind.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div>
                      <span className={kind.archivedAt ? "text-slate-500 line-through" : "font-medium text-slate-900"}>
                        {kind.label}
                      </span>
                      {kind.archivedAt ? <Badge className="ml-2" variant="secondary">Archived</Badge> : null}
                    </div>
                    <Button type="button" size="sm" variant="ghost" disabled={catalogBusy} aria-label={`${kind.archivedAt ? "Restore" : "Archive"} ${kind.label}`} onClick={() => void toggleKind(kind)}>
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

        <div role="tabpanel" id="admin-panel-audit" aria-labelledby="admin-tab-audit" hidden={tab !== "audit"}>
          {auditOpened ? <AuditPanel people={peopleData} /> : null}
        </div>
      </div>

      {personAction ? (
        <PersonActionDrawer action={personAction} onClose={() => setPersonAction(null)} onSave={refreshPeople} />
      ) : null}

      <Drawer open={createOpen} onOpenChange={setCreateOpen}>
        <DrawerContent
          title="Invite someone to Nirmaan"
          description="Create an account, then share the temporary password with the person directly."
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

    </div>
  );
}
