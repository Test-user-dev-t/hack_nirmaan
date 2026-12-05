import Link from "next/link";
import type { GrantDetail } from "@nirman/shared";
import { AppHeader } from "@/components/app-header";
import { Money } from "@/components/partners/money";
import { FundingForm, GrantForm } from "@/components/partners/partner-forms";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getOr404, requireManagerSession } from "@/lib/manager-page";

export default async function GrantPage({ params }: { params: Promise<{ grantId: string }> }) {
  const { user } = await requireManagerSession();
  const { grantId } = await params;
  const { grant } = await getOr404<{ grant: GrantDetail }>(`/api/grants/${encodeURIComponent(grantId)}`);

  return (
    <div className="min-h-screen bg-slate-50">
      <AppHeader user={user} />
      <main className="mx-auto max-w-5xl space-y-4 px-4 py-8 sm:px-6">
        <Link href={`/partners/${grant.partnerId}`} className="text-sm text-teal-800 hover:underline">
          Back to {grant.partnerName}
        </Link>
        <div>
          <h1 className="text-2xl font-semibold">{grant.title}</h1>
          <p className="text-sm text-slate-600">
            <Money currency={grant.currency} value={grant.allocated} /> of{" "}
            <Money currency={grant.currency} value={grant.totalAmount} /> allocated;{" "}
            <Money currency={grant.currency} value={grant.remaining} /> left.
          </p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Projects funded by this grant</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {grant.funding.length === 0 ? (
              <p className="text-sm text-slate-600">No project is linked yet.</p>
            ) : (
              <ul className="divide-y divide-slate-200 text-sm">
                {grant.funding.map((row, index) => (
                  <li key={row.projectId ?? `hidden-${index}`} className="flex flex-wrap justify-between gap-2 py-2">
                    {row.projectId ? (
                      <Link href={`/projects/${row.projectId}`} className="text-teal-800 hover:underline">
                        {row.label}
                      </Link>
                    ) : (
                      <span className="text-slate-600">{row.label}</span>
                    )}
                    <Money currency={grant.currency} value={row.amount} />
                  </li>
                ))}
              </ul>
            )}
            <div className="border-t border-slate-200 pt-4">
              <h2 className="mb-3 font-semibold">Link a project or change its amount</h2>
              {grant.linkableProjects.length === 0 ? (
                <p className="text-sm text-slate-600">You are not a member of any project.</p>
              ) : (
                <FundingForm grantId={grant.id} projects={grant.linkableProjects} />
              )}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Grant details</CardTitle>
          </CardHeader>
          <CardContent>
            <GrantForm grant={grant} />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
