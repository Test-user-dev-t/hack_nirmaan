"use client";

import { useRouter } from "next/navigation";
import { draftReportSchema, type ReportWorkflowDto } from "@nirman/shared";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { WorkflowForm } from "@/components/workflow/actions";
import { projectApi } from "@/components/workflow/endpoints";
import { apiPost } from "@/lib/api-client";

interface Period {
  periodStart: string;
  periodEnd: string;
}

export function ReportGenerator({ projectId, projectName, partners, defaultPeriod }: {
  projectId: string;
  projectName: string;
  partners: string[];
  defaultPeriod: Period;
}) {
  const router = useRouter();

  async function saveDraft(form: FormData) {
    const period = { periodStart: form.get("periodStart"), periodEnd: form.get("periodEnd") };
    draftReportSchema.parse(period);
    const { id } = await apiPost<ReportWorkflowDto>(`${projectApi(projectId)}/reports/draft`, period);
    toast.success("Draft saved");
    router.push(`/projects/${encodeURIComponent(projectId)}/reports/${encodeURIComponent(id)}`);
  }

  return <Card className="min-w-0 border-nirmaan-blue/20 text-nirmaan-blue print:hidden">
    <CardHeader>
      <CardTitle>Reporting period</CardTitle>
      <CardDescription>Save a draft to review the approved progress and evidence before submitting it.</CardDescription>
    </CardHeader>
    <CardContent className="space-y-4">
      <dl className="space-y-2 rounded-lg border border-nirmaan-blue/20 p-3 text-sm">
        <div><dt>Project</dt><dd className="break-words font-semibold">{projectName}</dd></div>
        <div><dt>Funding partners</dt><dd className="break-words font-semibold">{partners.join(", ") || "No linked funders"}</dd></div>
      </dl>
      <WorkflowForm refreshAfterSave={false} label="Save draft" onSave={saveDraft}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0 space-y-1">
            <Label htmlFor="report-period-start">Period start</Label>
            <Input id="report-period-start" name="periodStart" type="date" defaultValue={defaultPeriod.periodStart} required />
          </div>
          <div className="min-w-0 space-y-1">
            <Label htmlFor="report-period-end">Period end</Label>
            <Input id="report-period-end" name="periodEnd" type="date" defaultValue={defaultPeriod.periodEnd} required />
          </div>
        </div>
      </WorkflowForm>
    </CardContent>
  </Card>;
}
