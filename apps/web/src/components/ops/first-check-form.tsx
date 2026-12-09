"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { submissionCheckSchema, type CheckDecision } from "@nirman/shared";
import { LabelledField } from "@/components/submissions/labelled-field";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";

export function FirstCheckForm({ submissionId }: { submissionId: string }) {
  const [decision, setDecision] = useState<CheckDecision | "">("");
  const [comment, setComment] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState("");
  const [saving, setSaving] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [saved, setSaved] = useState(false);
  const pending = useRef(false);
  const result = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (saved) result.current?.focus();
  }, [saved]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || unavailable || saved) return;
    setProblem("");
    const parsed = submissionCheckSchema.safeParse({ decision, comment });
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join("."), issue.message])));
      return;
    }
    setErrors({});
    pending.current = true;
    setSaving(true);
    try {
      await apiPost(`/api/submissions/${encodeURIComponent(submissionId)}/checks`, parsed.data);
      setSaved(true);
    } catch (error) {
      if (error instanceof ApiRequestError) {
        setErrors(error.fieldErrors);
        setProblem(error.message);
        setUnavailable([401, 403, 404, 409].includes(error.status));
      } else {
        setProblem("Could not save the check. Check your connection and try again.");
      }
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return (
    <div ref={result} tabIndex={-1} className="focus:outline-none">
      {saved ? (
        <div className="space-y-3">
          <Alert variant="success" role="status">
            {decision === "PASSED" ? "First check passed. The update is ready for Partnership review." : "Update sent back to the field staff member for correction."}
          </Alert>
          <Link href="/progress#first-check" className={buttonVariants({ variant: "outline" })}>Back to the queue</Link>
        </div>
      ) : (
        <form onSubmit={save} className="space-y-4" noValidate>
          <fieldset disabled={saving || unavailable} className="space-y-3" aria-describedby={errors.decision ? "check-decision-error" : undefined}>
            <legend className="text-sm font-medium">First-check decision</legend>
            <div className="flex flex-wrap gap-3">
              {([["PASSED", "Pass"], ["CHANGES_REQUESTED", "Send back"]] as const).map(([value, label]) => (
                <Label key={value} className="flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 px-3">
                  <input
                    type="radio"
                    name="check-decision"
                    value={value}
                    checked={decision === value}
                    onChange={() => setDecision(value)}
                    className="accent-indigo-600"
                  />
                  {label}
                </Label>
              ))}
            </div>
            {errors.decision ? <p id="check-decision-error" role="alert" className="text-sm text-indigo-700">{errors.decision}</p> : null}
            <LabelledField
              id="check-comment"
              label={decision === "CHANGES_REQUESTED" ? "What needs to change?" : "Note (optional)"}
              error={errors.comment}
            >
              {(props) => <Textarea {...props} required={decision === "CHANGES_REQUESTED"} maxLength={2000} value={comment} onChange={(event) => setComment(event.target.value)} />}
            </LabelledField>
          </fieldset>
          {problem ? <Alert variant="error" role="alert">{problem}</Alert> : null}
          <Button type="submit" loading={saving} disabled={unavailable}>Save first check</Button>
        </form>
      )}
    </div>
  );
}
