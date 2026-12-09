import Link from "next/link";
import { FolderKanban, Handshake, Plus } from "lucide-react";
import type { FunderPortfolio, PartnerListItem } from "@nirman/shared";
import { PartnerForm } from "@/components/partners/partner-forms";
import { PartnerPortfolio } from "@/components/partners/partner-portfolio";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { handleAccessError } from "@/lib/access";
import { apiGet } from "@/lib/api-server";
import { requireManagerSession } from "@/lib/manager-page";

export default async function PartnersPage() {
  await requireManagerSession();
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
        description="Manage donor accounts, grants, and reporting deadlines."
        actions={(
          <>
            <a href="#add-partner" className={buttonVariants({ className: "bg-emerald-900 hover:bg-emerald-800" })}><Plus aria-hidden="true" /> New partnership</a>
            <Link href="/projects/new" className={buttonVariants({ variant: "outline" })}><FolderKanban aria-hidden="true" /> Create project</Link>
          </>
        )}
      />
      {rows.length ? <PartnerPortfolio partners={rows} /> : (
        <EmptyState icon={Handshake} title="No CSR partners yet" description="Add a partnership to start tracking grants and reporting deadlines." />
      )}
      <PartnerForm cardId="add-partner" title="New partnership" description="Record the organisation and primary contact." />
    </>
  );
}
