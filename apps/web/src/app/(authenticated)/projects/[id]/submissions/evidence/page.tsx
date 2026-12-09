import Link from "next/link";
import { ImageIcon } from "lucide-react";
import type { ProjectDetail, SubmissionListItem } from "@nirman/shared";
import { loadSubmission, submissionsPath } from "@/components/reviews/review-data";
import { EvidenceGallery } from "@/components/submissions/evidence-gallery";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { handleAccessError } from "@/lib/access";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

const UPDATES_PER_PAGE = 6;

export default async function EvidencePage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  await requireServerSession();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const [{ project }, { submissions }] = await Promise.all([
    apiGet<{ project: ProjectDetail }>(`/api/projects/${encodeURIComponent(id)}`),
    apiGet<{ submissions: SubmissionListItem[] }>(submissionsPath(id)),
  ]).catch(handleAccessError);
  const withPhotos = submissions.filter((item) => item.photoCount > 0);
  const photoCount = withPhotos.reduce((total, item) => total + item.photoCount, 0);
  const pageCount = Math.ceil(withPhotos.length / UPDATES_PER_PAGE);
  const request = Number(query.page);
  const page = Number.isSafeInteger(request) && request > 0 ? Math.min(request, Math.max(1, pageCount)) : 1;
  const start = (page - 1) * UPDATES_PER_PAGE;
  const visible = await Promise.all(
    withPhotos.slice(start, start + UPDATES_PER_PAGE).map((item) => loadSubmission(id, item.id)),
  ).catch(handleAccessError);
  const base = `/projects/${id}/submissions`;

  return (
    <>
      <PageHeader
        crumbs={[{ label: project.code, href: `/projects/${id}` }, { label: "Submission history", href: base }, { label: "Evidence library" }]}
        title="Project evidence library"
        description="Review supporting photos and their consent and donor-sharing status."
      />
      {visible.length > 0 ? (
        <Card>
          <CardHeader><CardTitle>{photoCount} {photoCount === 1 ? "photo" : "photos"} in project evidence</CardTitle></CardHeader>
          <CardContent><EvidenceGallery key={page} submissions={visible} showSource /></CardContent>
        </Card>
      ) : <EmptyState icon={ImageIcon} title="No evidence yet" description="Photos attached to progress updates will appear here." />}
      {pageCount > 1 ? (
        <nav aria-label="Evidence pages" className="flex flex-wrap items-center gap-3">
          {page > 1 ? <Link href={`${base}/evidence?page=${page - 1}`} className={buttonVariants({ variant: "outline" })}>Previous</Link> : null}
          <span className="text-sm tabular-nums">Page {page} of {pageCount}</span>
          {page < pageCount ? <Link href={`${base}/evidence?page=${page + 1}`} className={buttonVariants({ variant: "outline" })}>Next</Link> : null}
        </nav>
      ) : null}
    </>
  );
}
