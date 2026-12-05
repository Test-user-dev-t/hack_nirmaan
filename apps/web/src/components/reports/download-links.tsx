import { buttonVariants } from "@/components/ui/button";

export function DownloadLinks({ projectId, reportId, label }: { projectId: string; reportId: string; label: string }) {
  const base = `/api/projects/${encodeURIComponent(projectId)}/reports/${encodeURIComponent(reportId)}/download`;
  return (
    <div className="flex flex-wrap gap-2">
      <a href={`${base}?format=pdf`} className={buttonVariants({ variant: "outline", size: "sm" })} aria-label={`Download ${label} as PDF`}>
        PDF
      </a>
      <a href={`${base}?format=xlsx`} className={buttonVariants({ variant: "outline", size: "sm" })} aria-label={`Download ${label} as Excel`}>
        Excel
      </a>
    </div>
  );
}
