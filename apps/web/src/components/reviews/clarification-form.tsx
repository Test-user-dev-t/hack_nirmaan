"use client";

import { useId } from "react";
import { ActionForm, Field } from "@/components/projects/form-parts";
import { Textarea } from "@/components/ui/textarea";
import { commentAction } from "@/lib/review-actions";

const PREFIX = "Clarification requested\n";


export function ClarificationForm({ projectId, submissionId }: { projectId: string; submissionId: string }) {
  const id = useId();
  const maxLength = 2000 - PREFIX.length;
  return (
    <ActionForm
      action={(state, data) => {
        const body = String(data.get("body") ?? "").trim();
        if (!body || body.length > maxLength) {
          return Promise.resolve({ ok: false, message: "Check your question.", fieldErrors: {
            body: body ? `Use up to ${maxLength} characters.` : "Enter the question you want answered.",
          } });
        }
        data.set("target", `submission:${submissionId}`);
        data.set("body", PREFIX + body);
        return commentAction(projectId, state, data);
      }}
      submitLabel="Send clarification request"
      footer="inline"
    >
      {(state) => (
        <Field idPrefix={id} name="body" label="Question for Operations" state={state} hint="Posts to the submission discussion. The update stays in the review queue.">
          {(props) => <Textarea {...props} rows={3} required maxLength={maxLength} />}
        </Field>
      )}
    </ActionForm>
  );
}
