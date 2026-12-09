"use client";

import { useId, useState } from "react";
import { CheckCircle2, Clock, ImageIcon, Lock } from "lucide-react";
import { formatDate, type SubmissionDetail } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";
import { NativeSelect } from "@/components/ui/native-select";
import { Label } from "@/components/ui/label";
import { evidenceStatus } from "./evidence-status";

const statuses = {
  eligible: { label: "Donor-report eligible", icon: CheckCircle2, variant: "success" },
  internal: { label: "Internal only", icon: Lock, variant: "secondary" },
  pending: { label: "Excluded until approved", icon: Clock, variant: "warning" },
  checkPreview: { label: "Check donor report preview", icon: Clock, variant: "warning" },
  excluded: { label: "Excluded from new reports", icon: Lock, variant: "secondary" },
} as const;

export function EvidenceGallery({ submissions, showSource = false }: { submissions: SubmissionDetail[]; showSource?: boolean }) {
  const id = useId();
  const [filter, setFilter] = useState("all");
  const photos = submissions.flatMap((submission) => submission.evidence.map((photo) => ({
    photo, submission, status: evidenceStatus(submission, photo),
  })));
  const visible = photos.filter(({ status }) => filter === "all" || status === filter);
  if (!photos.length) {
    return <p className="flex items-center gap-2 text-sm text-muted-foreground"><ImageIcon className="size-4" aria-hidden="true" /> No photos with this update.</p>;
  }

  return (
    <div className="space-y-3">
      <div className="max-w-xs space-y-1.5 print:hidden">
        <Label htmlFor={id}>Filter evidence</Label>
        <NativeSelect id={id} value={filter} onChange={(event) => setFilter(event.target.value)}>
          <option value="all">All items ({photos.length})</option>
          {Object.entries(statuses).map(([key, { label }]) => (
            <option key={key} value={key}>{label} ({photos.filter(({ status }) => status === key).length})</option>
          ))}
        </NativeSelect>
      </div>
      <p role="status" className="sr-only">{visible.length} matching photos</p>
      {visible.length === 0 ? <p className="text-sm text-muted-foreground">No photos match this filter.</p> : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {visible.map(({ photo, status, submission }) => {
            const { icon: Icon, label, variant } = statuses[status];
            return (
              <li key={photo.id} className="min-w-0 overflow-hidden rounded-lg border border-border bg-card">
                <a href={photo.readUrl} target="_blank" rel="noreferrer" className="block focus-visible:outline-offset-[-3px]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.readUrl} alt={photo.fileName} loading="lazy" className="aspect-video w-full bg-muted object-cover" />
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
                <div className="space-y-1.5 p-3">
                  <p className="break-all text-sm font-medium">{photo.fileName}</p>
                  {showSource ? <p className="text-xs text-muted-foreground">Submitted {formatDate(submission.submittedAt)} by {submission.submittedByName}</p> : null}
                  <Badge variant={variant}><Icon aria-hidden="true" />{label}</Badge>
                  <p className="text-xs text-muted-foreground">{photo.consentForReports ? "Consent recorded" : "No report consent"}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
