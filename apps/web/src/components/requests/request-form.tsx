"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { changeRequestKindSchema, type ActivityRow, type ChangeRequestWorkflowDto, type CreateChangeRequestWorkflowInput, type ProjectListItem } from "@nirman/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { AttachmentField, uploadAttachments, WorkflowForm } from "@/components/workflow/actions";
import { changeRequestHref, projectApi } from "@/components/workflow/endpoints";
import { loadWorkflow, type WorkflowResult } from "@/components/workflow/load";
import { WorkflowState } from "@/components/workflow/state";
import { apiGet, apiPost } from "@/lib/api-client";
import { readRequestForm, REQUEST_KIND_LABELS } from "./request-form-data";

export function RequestForm({ projects, defaultProject }: { projects: ProjectListItem[]; defaultProject?: string }) {
  const router = useRouter();
  const [projectId, setProjectId] = useState(defaultProject ?? "");
  const [kind, setKind] = useState<CreateChangeRequestWorkflowInput["kind"] | "">("");
  const [loaded, setLoaded] = useState<{ projectId: string; result: WorkflowResult<{ activities: ActivityRow[] }> }>();
  const needsLineItem = kind === "EXTRA_FUNDS" || kind === "TIMELINE_EXTENSION";
  const items = loaded?.projectId === projectId ? loaded.result : undefined;

  useEffect(() => {
    if (!projectId) return;
    let ignore = false;
    void loadWorkflow(apiGet<{ activities: ActivityRow[] }>(`${projectApi(projectId)}/activities`)).then((result) => {
      if (!ignore) setLoaded({ projectId, result });
    });
    return () => { ignore = true; };
  }, [projectId]);

  async function save(form: FormData) {
    const input = readRequestForm(form);
    if (!input.success) throw input.error;
    if (needsLineItem && !input.data.activityId) throw new Error("Choose the line item that needs a budget or date change.");
    const [key] = await uploadAttachments(form, "request-attachment", 1);
    const request = await apiPost<ChangeRequestWorkflowDto>("/api/requests", {
      ...input.data, ...(key ? { attachmentBlobKey: key } : {}),
    });
    router.push(changeRequestHref(request.id, request.projectId));
  }

  return <Card className="min-w-0 border-nirmaan-blue/20 text-nirmaan-blue">
    <CardHeader><CardTitle>New change request</CardTitle></CardHeader>
    <CardContent>
      {projects.length ? <WorkflowForm label="Send to Partnerships" onSave={save} refreshAfterSave={false}>
        <div className="space-y-1">
          <Label htmlFor="request-project">Project</Label>
          <NativeSelect id="request-project" name="projectId" required value={projectId} onChange={(event) => setProjectId(event.target.value)}>
            <option value="">Choose a project</option>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
          </NativeSelect>
        </div>
        {projectId ? (
          items?.state === "ready" ? <div className="space-y-1">
            <Label htmlFor="request-activity">{needsLineItem ? "Line item" : "Line item (optional)"}</Label>
            <NativeSelect key={projectId} id="request-activity" name="activityId" required={needsLineItem}>
              <option value="">{needsLineItem ? "Choose a line item" : "Whole project"}</option>
              {items.data.activities.filter((item) => !item.archivedAt).map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </NativeSelect>
          </div> : items ? <WorkflowState state={items.state} empty="No line items available." error="Could not load line items." />
            : <p role="status" className="text-sm">Loading line items…</p>
        ) : null}
        <div className="space-y-1">
          <Label htmlFor="request-kind">Request type</Label>
          <NativeSelect id="request-kind" name="kind" required value={kind} onChange={(event) => {
            const result = changeRequestKindSchema.safeParse(event.target.value);
            setKind(result.success ? result.data : "");
          }}>
            <option value="">Choose a request type</option>
            {changeRequestKindSchema.options.map((option) => <option value={option} key={option}>{REQUEST_KIND_LABELS[option]}</option>)}
          </NativeSelect>
        </div>
        {kind === "EXTRA_FUNDS" ? <div className="space-y-1">
          <Label htmlFor="request-amount">Amount requested (INR)</Label>
          <Input id="request-amount" name="amount" inputMode="decimal" required />
        </div> : null}
        <div className="space-y-1">
          <Label htmlFor="request-date">{kind === "TIMELINE_EXTENSION" ? "Proposed end date" : "Needed by (optional)"}</Label>
          <Input id="request-date" name="neededBy" type="date" required={kind === "TIMELINE_EXTENSION"} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="request-reason">Reason</Label>
          <Textarea id="request-reason" name="reason" maxLength={2000} required />
        </div>
        <AttachmentField id="request-attachment" label="Supporting attachment (optional)" />
      </WorkflowForm> : <p className="text-sm">You aren’t assigned to any projects.</p>}
    </CardContent>
  </Card>;
}
