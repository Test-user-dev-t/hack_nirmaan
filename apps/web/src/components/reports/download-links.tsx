import { FileDown, FileSpreadsheet } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

export function DownloadLinks({
  projectId,
  reportId,
  label,
  size = "sm",
}: {
  projectId: string;
  reportId: string;
  label: string;
  size?: "sm" | "default";
}) {
  const base = `/api/projects/${encodeURIComponent(projectId)}/reports/${encodeURIComponent(reportId)}/download`;
  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <a href={`${base}?format=pdf`} className={buttonVariants({ variant: "outline", size })} aria-label={`Download ${label} as PDF`}>
        <FileDown aria-hidden="true" />
        PDF
      </a>
      <a href={`${base}?format=xlsx`} className={buttonVariants({ variant: "outline", size })} aria-label={`Download ${label} as Excel`}>
        <FileSpreadsheet aria-hidden="true" />
        Excel
      </a>
    </div>
  );
}
