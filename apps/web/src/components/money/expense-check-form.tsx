"use client";

import { useState } from "react";
import { ActionForm, Field } from "@/components/projects/form-parts";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { apiPost } from "@/lib/api-client";
import { toFormState } from "@/lib/form-state";

export function ExpenseCheckForm({ projectId, expenseId }: { projectId: string; expenseId: string }) {
  const [decision, setDecision] = useState("");
  const path = `/api/projects/${encodeURIComponent(projectId)}/money/expenses/${encodeURIComponent(expenseId)}/checks`;

  return (
    <details className="w-full rounded-lg border border-stone-200 p-3">
      <summary className="cursor-pointer font-medium text-emerald-900">Check expense</summary>
      <div className="pt-4">
        <ActionForm
          action={async (_state, data) => {
            try {
              await apiPost(path, { decision: data.get("decision"), note: data.get("note") });
              setDecision("");
              return { ok: true, message: "Expense check saved.", fieldErrors: {} };
            } catch (error) {
              return toFormState(error);
            }
          }}
          submitLabel="Save expense check"
          footer="inline"
        >
          {(state) => (
            <>
              <Field idPrefix={expenseId} name="decision" label="Check decision" state={state}>
                {(props) => (
                  <NativeSelect {...props} required value={decision} onChange={(event) => setDecision(event.target.value)}>
                    <option value="">Choose a decision</option>
                    <option value="VERIFIED">Verify expense</option>
                    <option value="QUERIED">Query expense</option>
                  </NativeSelect>
                )}
              </Field>
              <Field idPrefix={expenseId} name="note" label={decision === "QUERIED" ? "Reason for query" : "Check note (optional)"} state={state}>
                {(props) => <Textarea {...props} maxLength={2000} required={decision === "QUERIED"} rows={3} />}
              </Field>
            </>
          )}
        </ActionForm>
      </div>
    </details>
  );
}
