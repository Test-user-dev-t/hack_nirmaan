import Link from "next/link";
import { FileSearch } from "lucide-react";
import { SUBMISSION_STATE_LABELS, formatDate, type ProjectDetail, type SubmissionListItem } from "@nirman/shared";
import { submissionsPath } from "@/components/reviews/review-data";
import { StateBadge } from "@/components/submissions/state-badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ListFilter } from "@/components/ui/list-filter";
import { PageHeader } from "@/components/ui/page-header";
import { TD, TH, TR } from "@/components/ui/table";
import { handleAccessError } from "@/lib/access";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export default async function SubmissionHistoryPage({ params }: { params: Promise<{ id: string }> }) {
  await requireServerSession();
  const { id } = await params;
  const [{ project }, { submissions }] = await Promise.all([
    apiGet<{ project: ProjectDetail }>(`/api/projects/${encodeURIComponent(id)}`),
    apiGet<{ submissions: SubmissionListItem[] }>(submissionsPath(id)),
  ]).catch(handleAccessError);
  const base = `/projects/${id}`;
  return (
    <>
      <PageHeader
        crumbs={[{ label: "Projects", href: "/projects" }, { label: project.code, href: base }, { label: "Submission history" }]}
        title="Submission history & evidence"
        description={project.name}
        actions={
          <>
            <Link href={`${base}/submissions/evidence`} className={buttonVariants({ variant: "outline" })}>Evidence library</Link>
            <Link href={`${base}?tab=progress`} className={buttonVariants({ variant: "outline" })}>Project progress</Link>
          </>
        }
      />
      {submissions.length ? (
        <ListFilter
          title="Progress updates"
          caption="Progress updates and supporting evidence"
          headers={<tr><TH>Reporting period</TH><TH>Status</TH><TH>Evidence</TH></tr>}
          itemLabel="updates"
          searchLabel="Search updates"
          searchPlaceholder="Date or submitter"
          filterLabel="Review status"
          filterOptions={Object.entries(SUBMISSION_STATE_LABELS).map(([value, label]) => ({ value, label }))}
          rows={submissions.map((item) => {
            const href = `${base}/submissions/${item.id}`;
            const period = `${formatDate(item.periodStart)} to ${formatDate(item.periodEnd)}`;
            return {
              id: item.id,
              searchText: `${period} ${item.submittedByName}`,
              filterValue: item.state,
              row: (
                <TR key={item.id}>
                  <TD>
                    <Link href={href} className="font-medium text-emerald-900 underline-offset-4 hover:underline">{period}</Link>
                    <span className="mt-1 block text-xs">{item.submittedByName} · {formatDate(item.submittedAt)}</span>
                  </TD>
                  <TD>
                    <StateBadge state={item.state} />
                    {item.supersededById ? <span className="mt-1 block text-xs">Correction submitted</span> : null}
                  </TD>
                  <TD>
                    {item.photoCount ? <Link href={`${href}#evidence`} className="underline">{item.photoCount} {item.photoCount === 1 ? "photo" : "photos"}<span className="sr-only"> for {period}</span></Link> : "None"}
                  </TD>
                </TR>
              ),
            };
          })}
        />
      ) : <EmptyState icon={FileSearch} title="No progress updates yet" description="Submitted updates and their evidence will appear here." />}
    </>
  );
}
