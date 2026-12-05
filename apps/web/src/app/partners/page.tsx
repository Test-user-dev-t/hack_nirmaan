import Link from "next/link";
import type { PartnerListItem } from "@nirman/shared";
import { AppHeader } from "@/components/app-header";
import { PartnerForm } from "@/components/partners/partner-forms";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiGet } from "@/lib/api-server";
import { requireManagerSession } from "@/lib/manager-page";

export default async function PartnersPage() {
  const { user } = await requireManagerSession();
  const { partners } = await apiGet<{ partners: PartnerListItem[] }>("/api/partners");
  return (
    <div className="min-h-screen bg-slate-50">
      <AppHeader user={user} />
      <main className="mx-auto max-w-5xl space-y-4 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-semibold">Partners</h1>
        <Card>
          <CardHeader>
            <CardTitle>All partners</CardTitle>
          </CardHeader>
          <CardContent>
            {partners.length === 0 ? (
              <p className="text-sm text-slate-600">No partners yet. Add the first one below.</p>
            ) : (
              <ul className="divide-y divide-slate-200">
                {partners.map((partner) => (
                  <li key={partner.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <div>
                      <Link href={`/partners/${partner.id}`} className="font-medium text-teal-800 hover:underline">
                        {partner.name}
                      </Link>
                      <p className="text-slate-600">
                        {[partner.contactName, partner.contactEmail].filter(Boolean).join(", ") || "No contact details"}
                      </p>
                    </div>
                    <p className="text-slate-600">
                      {partner.grantCount} grant(s), {partner.projectCount} project(s)
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Add a partner</CardTitle>
          </CardHeader>
          <CardContent>
            <PartnerForm />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
