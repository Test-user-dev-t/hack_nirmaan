"use client";

import { useRouter } from "next/navigation";
import { markReportSentSchema, type ReportStatus, type ReportWorkflowDto, type Role } from "@nirman/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { dateTimeValue, WorkflowForm } from "@/components/workflow/actions";
import { reportApi } from "@/components/workflow/endpoints";
import { apiPost } from "@/lib/api-client";

export function ReportWorkflowActions({ projectId, id, status, role }: { projectId: string; id: string; status?: ReportStatus; role: Role }) {
  const router = useRouter();

  async function advance(action: "submit" | "finalise" | "sent", body: object = {}) {
    const snapshot = await apiPost<ReportWorkflowDto>(`${reportApi(id)}/${action}`, body);
    router.push(`/projects/${encodeURIComponent(projectId)}/reports/${encodeURIComponent(snapshot.id)}`);
  }
  if (status === "DRAFT" && role === "ops") return <Card className="border-nirmaan-blue/20 text-nirmaan-blue">
    <CardHeader><CardTitle>Send for review</CardTitle></CardHeader>
    <CardContent><WorkflowForm refreshAfterSave={false} label="Submit to Partnerships" onSave={() => advance("submit")} /></CardContent>
  </Card>;
  if (status === "SUBMITTED" && role === "partnership") return <Card className="border-nirmaan-blue/20 text-nirmaan-blue">
    <CardHeader><CardTitle>Review and finalise</CardTitle></CardHeader>
    <CardContent><WorkflowForm refreshAfterSave={false} label="Finalise report" onSave={() => advance("finalise")} /></CardContent>
  </Card>;
  if (status === "FINALISED" && role === "partnership") return <Card className="border-nirmaan-blue/20 text-nirmaan-blue">
    <CardHeader><CardTitle>Record when the report was sent</CardTitle></CardHeader>
    <CardContent>
      <WorkflowForm refreshAfterSave={false} label="Mark sent to donor"
        onSave={(form) => advance("sent", markReportSentSchema.parse({ sentToDonorAt: dateTimeValue(form.get("sentToDonorAt")) }))}>
        <div className="max-w-sm space-y-1">
          <Label htmlFor="report-sent-at">Sent at (local time)</Label>
          <Input id="report-sent-at" name="sentToDonorAt" type="datetime-local" required />
        </div>
      </WorkflowForm>
    </CardContent>
  </Card>;
  return null;
}
