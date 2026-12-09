import Link from "next/link";
import { FolderKanban, Handshake, Plus } from "lucide-react";
import { MANAGER_ROLES, hasRole, type FunderPortfolio, type PartnerListItem } from "@nirman/shared";
import { PartnerForm } from "@/components/partners/partner-forms";
import { PartnerPortfolio } from "@/components/partners/partner-portfolio";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { handleAccessError } from "@/lib/access";
import { apiGet } from "@/lib/api-server";
import { requirePartnershipViewSession } from "@/lib/manager-page";

export default async function PartnersPage() {
  const { user } = await requirePartnershipViewSession();
  const canManage = hasRole(user, MANAGER_ROLES);
  const [{ partners }, { funders }] = await Promise.all([
    apiGet<{ partners: PartnerListItem[] }>("/api/partners"),
    apiGet<FunderPortfolio>("/api/partners/portfolio"),
  ]).catch(handleAccessError);
  const contacts = new Map(partners.map((partner) => [partner.id, partner]));
  const rows = funders.map((funder) => {
    const partner = contacts.get(funder.partnerId);
    return { ...funder, contactName: partner?.contactName ?? null, contactEmail: partner?.contactEmail ?? null };
  });

  return (
    <>
      <PageHeader
        title="CSR partnerships"
        description="Donor accounts, grants, and reporting deadlines."
        actions={canManage ? (
          <>
            <a href="#add-partner" className={buttonVariants({ className: "bg-indigo-900 hover:bg-indigo-800" })}><Plus aria-hidden="true" /> New partnership</a>
            <Link href="/projects/new" className={buttonVariants({ variant: "outline" })}><FolderKanban aria-hidden="true" /> Create project</Link>
          </>
        ) : undefined}
      />
      {rows.length ? <PartnerPortfolio partners={rows} /> : (
        <EmptyState icon={Handshake} title="No CSR partners yet" description={canManage ? "Add a partnership to start tracking grants and reporting deadlines." : undefined} />
      )}
      {canManage ? (<PartnerForm cardId="add-partner" title="New partnership" description="Record the organisation and primary contact." />) : null}
    </>
  );
}
