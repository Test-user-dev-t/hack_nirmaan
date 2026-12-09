import Image from "next/image";
import Link from "next/link";
import { History, ImageIcon } from "lucide-react";
import { SUBMISSION_STATE_LABELS, formatDate, type ProjectDetail, type ReportDueRow, type ReportListItem, type SubmissionDetail, type SubmissionListItem } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { apiGet } from "@/lib/api-server";
import { ProjectSectionLink } from "./project-section-link";

export function ProjectEvidence({ projectId, submissions }: { projectId: string; submissions: SubmissionListItem[] }) {
  const approved = submissions.filter((item) => item.state === "approved" && item.photoCount);
  const base = `/projects/${encodeURIComponent(projectId)}`;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Verified field evidence</CardTitle>
        <CardDescription>Photos attached to approved progress updates, with consent recorded for each photo.</CardDescription>
      </CardHeader>
      <CardContent>
        {approved.length ? (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {approved.map((item) => (
              <li key={item.id}>
                <Link href={`${base}/submissions/${item.id}`} className="flex h-full items-start gap-3 rounded-lg border border-border p-4 text-sm hover:border-ring">
                  <ImageIcon className="size-5 shrink-0 text-primary" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block font-semibold text-primary">{formatDate(item.periodStart)} – {formatDate(item.periodEnd)}</span>
                    <span className="block break-words text-muted-foreground">{item.photoCount} {item.photoCount === 1 ? "photo" : "photos"} · {item.submittedByName}</span>
                    <Badge variant="success" className="mt-2">Approved update</Badge>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : <EmptyState icon={ImageIcon} title="No verified photos yet" description="Evidence appears here after its progress update is approved." />}
      </CardContent>
    </Card>
  );
}

export async function ProjectEvidencePreview({ projectId, submissionId }: { projectId: string; submissionId: string }) {
  const path = `/projects/${encodeURIComponent(projectId)}/submissions/${encodeURIComponent(submissionId)}`;
  const { submission } = await apiGet<{ submission: SubmissionDetail }>(`/api${path}`);
  return (
    <Card>
      <CardHeader actions={<Link href={path} className="text-sm font-semibold text-primary hover:underline">Open progress update</Link>}>
        <CardTitle>Latest verified photos</CardTitle>
      </CardHeader>
      <CardContent>
        {submission.state === "approved" && submission.evidence.length ? (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {submission.evidence.slice(0, 3).map((photo) => (
              <li key={photo.id} className="min-w-0 rounded-lg border border-border p-3 text-sm">
                <a href={photo.readUrl} className="block break-words font-semibold text-primary hover:underline">
                  <Image unoptimized src={photo.readUrl} alt="" width={640} height={360} className="mb-2 aspect-video w-full rounded-md bg-muted object-cover" />
                  {photo.fileName}
                </a>
                <p className="mt-1 text-muted-foreground">{photo.consentForReports ? "Donor-report consent recorded" : "Internal evidence"}</p>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted-foreground">No verified photos in this update.</p>}
      </CardContent>
    </Card>
  );
}

export function ProjectHistory({ project, submissions, reports }: { project: ProjectDetail; submissions: SubmissionListItem[]; reports: ReportListItem[] }) {
  const base = `/projects/${encodeURIComponent(project.id)}`;
  const events = [
    ...project.kpis.flatMap((kpi) => kpi.commitments.map((version) => ({
      id: version.id, at: version.createdAt, who: version.changedByName,
      label: version.version === 1 ? `Set the baseline commitment for ${kpi.name}` : `Revised ${kpi.name} to version ${version.version}`,
      description: version.reason, href: `${base}?tab=commitments`,
    }))),
    ...submissions.map((update) => ({
      id: update.id, at: update.submittedAt, who: update.submittedByName,
      label: update.supersedesId ? "Submitted a corrected progress update" : "Submitted a progress update",
      description: `${formatDate(update.periodStart)} – ${formatDate(update.periodEnd)} · ${SUBMISSION_STATE_LABELS[update.state]}`,
      href: `${base}/submissions/${update.id}`,
    })),
    ...reports.flatMap((report) => {
      const href = `${base}/reports/${report.id}`;
      const description = `${formatDate(report.periodStart)} – ${formatDate(report.periodEnd)}`;
      return [
        { id: report.id, at: report.generatedAt, who: report.generatedByName, label: `Generated donor report v${report.versionNo}`, description, href },
        ...(report.issue ? [{ id: `issue-${report.id}`, at: report.issue.issuedAt, who: report.issue.issuedByName, label: `Issued donor report v${report.versionNo}`, description, href }] : []),
      ];
    }),
  ].sort((a, b) => b.at.localeCompare(a.at));

  return (
    <Card>
      <CardHeader><CardTitle>Activity history</CardTitle><CardDescription>Commitment versions, progress submissions, and donor reports.</CardDescription></CardHeader>
      <CardContent>
        {events.length ? (
          <ol className="space-y-3 border-l border-border pl-4">
            {events.map((event) => (
              <li className="text-sm" key={event.id}>
                <p className="text-xs text-muted-foreground">{formatDate(event.at)} · {event.who}</p>
                <ProjectSectionLink href={event.href} className="break-words font-semibold text-primary hover:underline">{event.label}</ProjectSectionLink>
                <p className="whitespace-pre-wrap break-words text-muted-foreground">{event.description}</p>
              </li>
            ))}
          </ol>
        ) : <EmptyState icon={History} title="No activity yet" description="Changes and updates will appear as the project progresses." />}
      </CardContent>
    </Card>
  );
}

const DUE_LABELS: Record<ReportDueRow["status"], string> = {
  upcoming: "Upcoming", due_soon: "Due soon", overdue: "Overdue", met: "Issued", cancelled: "Cancelled",
};

export function ProjectReportSchedule({ dues, projectId }: { dues: ReportDueRow[]; projectId: string }) {
  return (
    <Card>
      <CardHeader><CardTitle>Reporting schedule</CardTitle></CardHeader>
      <CardContent>
        {dues.length ? (
          <ul className="divide-y divide-border">
            {dues.map((due) => (
              <li key={due.id} className="flex flex-wrap items-start justify-between gap-2 py-2 text-sm">
                <div>
                  <p className="font-medium">{due.kindLabel}</p>
                  <p className="text-muted-foreground">Due {formatDate(due.dueOn)} · {formatDate(due.periodStart)} – {formatDate(due.periodEnd)}</p>
                  {due.metBy ? <Link href={`/projects/${projectId}/reports/${due.metBy.snapshotId}`} className="font-medium text-primary hover:underline">Open issued report</Link> : null}
                </div>
                <Badge variant={due.status === "overdue" ? "danger" : due.status === "due_soon" ? "warning" : due.status === "met" ? "success" : "secondary"}>{DUE_LABELS[due.status]}</Badge>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted-foreground">No report deadlines have been scheduled.</p>}
      </CardContent>
    </Card>
  );
}
