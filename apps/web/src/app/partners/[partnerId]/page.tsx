import Link from "next/link";
import { formatDate, type PartnerDetail } from "@nirman/shared";
import { AppHeader } from "@/components/app-header";
import { Money } from "@/components/partners/money";
import { GrantForm, PartnerForm } from "@/components/partners/partner-forms";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getOr404, requireManagerSession } from "@/lib/manager-page";

export default async function PartnerPage({ params }: { params: Promise<{ partnerId: string }> }) {
  const { user } = await requireManagerSession();
  const { partnerId } = await params;
  const { partner } = await getOr404<{ partner: PartnerDetail }>(`/api/partners/${encodeURIComponent(partnerId)}`);

  return (
    <div className="min-h-screen bg-slate-50">
      <AppHeader user={user} />
      <main className="mx-auto max-w-5xl space-y-4 px-4 py-8 sm:px-6">
        <Link href="/partners" className="text-sm text-teal-800 hover:underline">
          Back to partners
        </Link>
        <h1 className="text-2xl font-semibold">{partner.name}</h1>
        <Card>
          <CardHeader>
            <CardTitle>Grants</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {partner.grants.length === 0 ? (
              <p className="text-sm text-slate-600">No grants yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[36rem] text-left text-sm">
                  <thead className="text-xs text-slate-500">
                    <tr>
                      <th scope="col" className="py-2 font-medium">Grant</th>
                      <th scope="col" className="py-2 font-medium">Dates</th>
                      <th scope="col" className="py-2 text-right font-medium">Amount</th>
                      <th scope="col" className="py-2 text-right font-medium">Allocated</th>
                      <th scope="col" className="py-2 text-right font-medium">Left</th>
                    </tr>
                  </thead>
                  <tbody>
                    {partner.grants.map((grant) => (
                      <tr key={grant.id} className="border-t border-slate-200">
                        <td className="py-2">
                          <Link href={`/grants/${grant.id}`} className="font-medium text-teal-800 hover:underline">
                            {grant.title}
                          </Link>
                        </td>
                        <td className="py-2">
                          {formatDate(grant.startDate)} to {grant.endDate ? formatDate(grant.endDate) : "open"}
                        </td>
                        <td className="py-2 text-right"><Money currency={grant.currency} value={grant.totalAmount} /></td>
                        <td className="py-2 text-right"><Money currency={grant.currency} value={grant.allocated} /></td>
                        <td className="py-2 text-right"><Money currency={grant.currency} value={grant.remaining} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="border-t border-slate-200 pt-4">
              <h2 className="mb-3 font-semibold">Add a grant</h2>
              <GrantForm partnerId={partner.id} />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Projects funded</CardTitle>
          </CardHeader>
          <CardContent>
            {partner.projects.length === 0 ? (
              <p className="text-sm text-slate-600">No projects are funded by this partner yet.</p>
            ) : (
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {partner.projects.map((project, index) => (
                  <li key={project.projectId ?? `hidden-${index}`}>
                    {project.projectId ? (
                      <Link href={`/projects/${project.projectId}`} className="text-teal-800 hover:underline">
                        {project.label}
                      </Link>
                    ) : (
                      <span className="text-slate-600">{project.label}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Partner details</CardTitle>
          </CardHeader>
          <CardContent>
            <PartnerForm partnerId={partner.id} values={partner} />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
