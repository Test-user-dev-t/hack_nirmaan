import type { PeopleOptions } from "@nirman/shared";
import { Accounts } from "@/components/admin/accounts";
import { requireServerSession } from "@/lib/session";
import { getAdminData } from "../admin-api";

export default async function AccountsPage() {
  const [{ user }, options] = await Promise.all([
    requireServerSession(),
    getAdminData<PeopleOptions>("/api/people"),
  ]);

  return <Accounts options={options} currentUserId={user.id} />;
}
