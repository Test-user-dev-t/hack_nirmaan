"use client";

import { forwardChangeRequestSchema, recordDonorDecisionSchema, type ChangeRequestStatus } from "@nirman/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { AttachmentField, uploadAttachments, WorkflowForm } from "@/components/workflow/actions";
import { changeRequestApi } from "@/components/workflow/endpoints";
import { apiPost } from "@/lib/api-client";

export function RequestDecisionActions({ id, status }: { id: string; status: ChangeRequestStatus }) {
  const base = changeRequestApi(id);
  if (status === "PENDING") return <Card className="text-nirmaan-blue">
    <CardHeader><CardTitle>Forward to donor</CardTitle></CardHeader>
    <CardContent>
      <WorkflowForm label="Mark forwarded to donor" onSave={() => apiPost(`${base}/forward`, forwardChangeRequestSchema.parse({}))}>
        <p className="text-sm">Share the request with the donor, then record that it was forwarded.</p>
      </WorkflowForm>
    </CardContent>
  </Card>;
  if (status !== "FORWARDED_TO_DONOR") return null;

  async function save(form: FormData) {
    const decision = {
      decision: form.get("decision"),
      decidedByName: form.get("decidedByName"),
      decidedOn: form.get("decidedOn"),
      note: String(form.get("note") ?? "").trim() || undefined,
    };
    recordDonorDecisionSchema.omit({ evidenceBlobKey: true }).parse(decision);
    const [evidenceBlobKey] = await uploadAttachments(form, "decision-evidence", 1);
    await apiPost(`${base}/donor-decision`, recordDonorDecisionSchema.parse({ ...decision, evidenceBlobKey }));
  }

  return <Card className="text-nirmaan-blue">
    <CardHeader><CardTitle>Record the donor’s decision</CardTitle></CardHeader>
    <CardContent>
      <WorkflowForm label="Save donor decision" onSave={save}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="decision-outcome">Donor decision</Label>
            <NativeSelect id="decision-outcome" name="decision" defaultValue="" required>
              <option value="">Choose a decision</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
            </NativeSelect>
          </div>
          <div className="min-w-0 space-y-1">
            <Label htmlFor="decision-date">Decision date</Label>
            <Input id="decision-date" name="decidedOn" type="date" required />
          </div>
        </div>
        <div className="space-y-1">
          <Label htmlFor="decision-maker">Donor decision maker</Label>
          <Input id="decision-maker" name="decidedByName" maxLength={200} required />
        </div>
        <AttachmentField id="decision-evidence" label="Decision evidence" required />
        <div className="space-y-1">
          <Label htmlFor="decision-note">Decision note (optional)</Label>
          <Textarea id="decision-note" name="note" maxLength={2000} />
        </div>
      </WorkflowForm>
    </CardContent>
  </Card>;
}
