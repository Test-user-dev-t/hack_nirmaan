"use client";

import { useId, useState } from "react";
import { createEscalationSchema } from "@nirman/shared";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { WorkflowForm } from "@/components/workflow/actions";
import { apiPost } from "@/lib/api-client";

export function EscalateProject({ projectId, role }: { projectId: string; role: "ops" | "partnership" }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const againstRole = role === "ops" ? "partnership" : "ops";

  return <div className="space-y-3 text-nirmaan-blue">
    <Button type="button" variant="outline" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>Escalate</Button>
    <div id={id} hidden={!open} className="max-w-md rounded-lg border border-nirmaan-blue/30 bg-white p-3">
      <WorkflowForm label="Send to Admin" success="Escalation sent to Admin." reset
        onSave={(form) => apiPost("/api/escalations", createEscalationSchema.parse({ projectId, againstRole, reason: form.get("reason") }))}>
        <p className="text-sm">Escalate an issue with {againstRole === "ops" ? "Operations" : "Partnerships"}.</p>
        <div className="space-y-1">
          <Label htmlFor={id + "-reason"}>Reason for escalating</Label>
          <Textarea id={id + "-reason"} name="reason" required maxLength={2000} />
        </div>
      </WorkflowForm>
    </div>
  </div>;
}
