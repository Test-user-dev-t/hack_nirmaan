"use client";

import { useId } from "react";
import { createInteractionSchema, INTERACTION_TYPES, type ProjectMemberDto } from "@nirman/shared";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { apiPost } from "@/lib/api-client";
import { AttachmentField, dateTimeValue, uploadAttachments, WorkflowForm } from "@/components/workflow/actions";
import { INTERACTION_LABELS } from "./interaction-labels";

export function LogInteraction({ projectId, members }: { projectId: string; members: ProjectMemberDto[] }) {
  const id = useId();
  const attachmentId = `${id}-attachments`;

  async function save(form: FormData) {
    const input = createInteractionSchema.parse({
      projectId,
      type: form.get("type"),
      occurredAt: dateTimeValue(form.get("occurredAt")),
      participants: String(form.get("participants") ?? "").split(",").map((name) => name.trim()).filter(Boolean),
      summary: form.get("summary"),
      mentionedUserIds: form.getAll("mentionedUserIds"),
    });
    await apiPost("/api/interactions", { ...input, attachments: await uploadAttachments(form, attachmentId, 20) });
    window.location.reload();
  }

  return <WorkflowForm label="Log interaction" onSave={save} success="Interaction logged." reset refreshAfterSave={false}>
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1">
        <Label htmlFor={id + "-type"}>Type</Label>
        <NativeSelect id={id + "-type"} name="type">
          {INTERACTION_TYPES.map((type) => <option value={type} key={type}>{INTERACTION_LABELS[type]}</option>)}
        </NativeSelect>
      </div>
      <div className="min-w-0 space-y-1">
        <Label htmlFor={id + "-occurred"}>When it happened (local time)</Label>
        <Input id={id + "-occurred"} name="occurredAt" type="datetime-local" required />
      </div>
    </div>
    <div className="space-y-1">
      <Label htmlFor={id + "-participants"}>Participants</Label>
      <Input id={id + "-participants"} name="participants" placeholder="Separate names with commas" />
    </div>
    <div className="space-y-1">
      <Label htmlFor={id + "-summary"}>Summary</Label>
      <Textarea id={id + "-summary"} name="summary" required maxLength={4000} />
    </div>
    <AttachmentField id={attachmentId} label="Attachments (optional)" multiple />
    {members.length ? <fieldset className="space-y-1">
      <legend className="text-sm font-medium">@Mention project members</legend>
      <p className="text-sm">Selected members will be asked to acknowledge this interaction.</p>
      <div className="grid gap-x-4 sm:grid-cols-2">
        {members.map((member) => <label key={member.id} className="flex min-h-10 items-center gap-2 break-all text-sm">
          <input type="checkbox" className="size-4 shrink-0 accent-nirmaan-blue" name="mentionedUserIds" value={member.userId} />
          {member.name}
        </label>)}
      </div>
    </fieldset> : null}
  </WorkflowForm>;
}
