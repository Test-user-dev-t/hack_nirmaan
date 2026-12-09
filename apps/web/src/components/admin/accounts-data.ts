import type { PeopleOptions, Role } from "@nirman/shared";

export interface AdminAccount {
  id: string;
  name: string;
  email: string;
  role: Role;
  disabledAt: string | null;
}

export function listAccounts({ staff, people }: PeopleOptions): AdminAccount[] {
  const accounts = new Map<string, AdminAccount>();
  for (const { id, name, email, role, disabledAt } of [...staff, ...people]) {
    accounts.set(id, { id, name, email, role, disabledAt: disabledAt ?? null });
  }
  return [...accounts.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function filterAccounts(accounts: AdminAccount[], search: string, role: string, status: string) {
  const term = search.trim().toLowerCase();
  return accounts.filter((account) => {
    const matchesSearch = [account.name, account.email].some((value) => value.toLowerCase().includes(term));
    const matchesRole = !role || account.role === role;
    const matchesStatus = !status || Boolean(account.disabledAt) === (status === "inactive");
    return matchesSearch && matchesRole && matchesStatus;
  });
}
