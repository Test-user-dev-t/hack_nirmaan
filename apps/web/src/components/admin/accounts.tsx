"use client";

import { useRef, useState } from "react";
import { CheckCircle2, CircleMinus, Plus, UsersRound } from "lucide-react";
import { ALL_ROLES, ROLE_LABELS, type PeopleOptions } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { AccountStatus, type AccountAction } from "./account-status";
import { filterAccounts, listAccounts, type AdminAccount } from "./accounts-data";
import { CreateAccount } from "./create-account";

function StatusBadge({ account }: { account: AdminAccount }) {
  return account.disabledAt ? (
    <Badge variant="secondary"><CircleMinus aria-hidden="true" /> Inactive</Badge>
  ) : (
    <Badge variant="success"><CheckCircle2 aria-hidden="true" /> Active</Badge>
  );
}

export function Accounts({ options, currentUserId }: { options: PeopleOptions; currentUserId: string }) {
  const [accounts, setAccounts] = useState(() => listAccounts(options));
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("active");
  const [creating, setCreating] = useState(false);
  const [selection, setSelection] = useState<{ account: AdminAccount; action: AccountAction } | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const visible = filterAccounts(accounts, search, role, status);

  function actions(account: AdminAccount) {
    if (account.id === currentUserId) return <span className="text-sm text-muted-foreground">Your account</span>;
    const choices: AccountAction[] = account.disabledAt ? ["reactivate"] : ["deactivate", "delete"];

    return (
      <div className="flex flex-wrap gap-2">
        {choices.map((action) => (
          <Button
            key={action}
            size="sm"
            variant={action === "delete" ? "ghost" : "outline"}
            className={action === "delete" ? "text-destructive hover:text-destructive" : undefined}
            aria-label={`${action[0].toUpperCase()}${action.slice(1)} ${account.name}`}
            onClick={() => setSelection({ account, action })}
          >
            <span className="capitalize">{action}</span>
          </Button>
        ))}
      </div>
    );
  }

  return (
    <>
      <PageHeader
        title="Accounts"
        description="Create accounts and manage sign-in access."
        actions={<Button onClick={() => setCreating(true)}><Plus aria-hidden="true" /> Create account</Button>}
      />
      <Card className="border-border shadow-none">
        <CardHeader>
          <CardTitle>Users</CardTitle>
          <p role="status" className="text-sm text-muted-foreground">{visible.length} {visible.length === 1 ? "account" : "accounts"}</p>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
          <div className="space-y-1.5">
            <Label htmlFor="account-search">Search by name or email</Label>
            <Input ref={searchInput} id="account-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="account-role-filter">Role</Label>
            <NativeSelect id="account-role-filter" value={role} onChange={(event) => setRole(event.target.value)}>
              <option value="">All roles</option>
              {ALL_ROLES.map((value) => <option key={value} value={value}>{ROLE_LABELS[value]}</option>)}
            </NativeSelect>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="account-status-filter">Status</Label>
            <NativeSelect id="account-status-filter" value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="">All statuses</option>
            </NativeSelect>
          </div>
        </CardContent>
        {visible.length === 0 ? (
          <CardContent>
            <EmptyState icon={UsersRound} title="No accounts found" description="Change the search or filters to see more accounts." />
          </CardContent>
        ) : (
          <>
            <ul aria-label="User accounts" className="divide-y divide-border border-t border-border md:hidden">
              {visible.map((account) => (
                <li key={account.id} className="space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold">{account.name}</p>
                      <p className="break-all text-sm text-muted-foreground">{account.email}</p>
                    </div>
                    <StatusBadge account={account} />
                  </div>
                  <p className="text-sm text-muted-foreground">{ROLE_LABELS[account.role]}</p>
                  {actions(account)}
                </li>
              ))}
            </ul>
            <div className="hidden md:block">
              <Table caption="User accounts">
                <THead className="border-border bg-muted">
                  <TR><TH>Account</TH><TH>Role</TH><TH>Status</TH><TH>Actions</TH></TR>
                </THead>
                <TBody>
                  {visible.map((account) => (
                    <TR key={account.id}>
                      <TD><p className="font-semibold">{account.name}</p><p className="break-all text-muted-foreground">{account.email}</p></TD>
                      <TD>{ROLE_LABELS[account.role]}</TD>
                      <TD><StatusBadge account={account} /></TD>
                      <TD>{actions(account)}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
          </>
        )}
      </Card>
      {creating && (
        <CreateAccount
          partners={options.partners}
          sites={options.sites}
          onCreated={(account) => {
            setAccounts((items) => [...items, account].sort((a, b) => a.name.localeCompare(b.name)));
            setSearch(account.email);
            setRole("");
            setStatus("active");
          }}
          onClose={() => setCreating(false)}
        />
      )}
      {selection && (
        <AccountStatus
          {...selection}
          onClose={() => setSelection(null)}
          onSaved={(id, disabledAt, message) => {
            setAccounts((items) => items.map((item) => item.id === id ? { ...item, disabledAt } : item));
            setSelection(null);
            toast.success(message);
            requestAnimationFrame(() => searchInput.current?.focus());
          }}
        />
      )}
    </>
  );
}
