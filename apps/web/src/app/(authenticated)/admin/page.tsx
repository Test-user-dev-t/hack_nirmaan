import { redirect } from "next/navigation";
import {
  ADMIN_ROLES,
  hasRole,
  type ExpenseCategoryRow,
  type PeopleOptions,
  type ReportKindRow,
} from "@nirman/shared";
import { AdminConsole } from "@/components/admin/admin-console";
import { PageHeader } from "@/components/ui/page-header";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export default async function AdminPage() {
  const { user } = await requireServerSession();
  if (!hasRole(user, ADMIN_ROLES)) redirect("/forbidden");

  const [people, categoriesRes, kindsRes] = await Promise.all([
    apiGet<PeopleOptions>("/api/people"),
    apiGet<{ categories: ExpenseCategoryRow[] }>("/api/catalog/expense-categories?includeArchived=true"),
    apiGet<{ kinds: ReportKindRow[] }>("/api/catalog/report-kinds?includeArchived=true"),
  ]);

  return (
    <>
      <PageHeader
        title="Administration & Audit"
        description="Provision accounts, configure expense & report masters, and inspect the immutable governance trail."
      />
      <AdminConsole
        initialPeople={people}
        initialCategories={categoriesRes.categories}
        initialKinds={kindsRes.kinds}
        currentUserId={user.id}
      />
    </>
  );
}
