"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatDate, type CommentsResponse } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { ActionForm, Field } from "@/components/projects/form-parts";
import { apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { commentAction } from "@/lib/review-actions";

function ResolveButton({ projectId, commentId }: { projectId: string; commentId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function resolve(): Promise<void> {
    setBusy(true);
    setError("");
    try {
      await apiPost(`/api/projects/${encodeURIComponent(projectId)}/comments/${encodeURIComponent(commentId)}/resolve`, {});
      router.refresh();
    } catch (problem) {
      setError(problem instanceof ApiRequestError ? problem.message : "Could not resolve. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <Button type="button" variant="outline" size="sm" onClick={resolve} disabled={busy}>
        {busy ? "Resolving..." : "Mark resolved"}
      </Button>
      {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}

/** Comments and blockers, with a form to add one. Every project member may comment and resolve. */
export function CommentsPanel({ projectId, data }: { projectId: string; data: CommentsResponse }) {
  const single = data.targets.length === 1 ? data.targets[0] : null;
  return (
    <div className="space-y-4">
      {data.comments.length === 0 ? (
        <p className="text-sm text-slate-600">No comments yet.</p>
      ) : (
        <ul className="space-y-3">
          {data.comments.map((comment) => (
            <li key={comment.id} className="space-y-1 rounded-md border border-slate-200 p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                {comment.isBlocker ? (
                  <Badge className={comment.resolvedAt ? "bg-slate-100 text-slate-800" : "bg-red-100 text-red-800"}>
                    {comment.resolvedAt ? "Blocker (resolved)" : "Blocker"}
                  </Badge>
                ) : null}
                {!single ? <span className="text-slate-600">{comment.target.label}</span> : null}
              </div>
              <p className="whitespace-pre-wrap break-words">{comment.body}</p>
              <p className="text-xs text-slate-500">
                {comment.authorName}, {formatDate(comment.createdAt)}
                {comment.resolvedAt ? ` · Resolved by ${comment.resolvedByName}, ${formatDate(comment.resolvedAt)}` : ""}
              </p>
              {comment.resolvedAt ? null : <ResolveButton projectId={projectId} commentId={comment.id} />}
            </li>
          ))}
        </ul>
      )}

      {data.targets.length === 0 ? (
        <p className="text-sm text-slate-600">Add a milestone first, then you can comment on it.</p>
      ) : (
        <ActionForm action={commentAction.bind(null, projectId)} submitLabel="Add comment">
          {(state) => (
            <>
              {single ? (
                <input type="hidden" name="target" value={`${single.kind}:${single.id}`} />
              ) : (
                <Field idPrefix="comment" name="target" label="About" state={state}>
                  {(props) => (
                    <NativeSelect {...props} defaultValue="">
                      <option value="" disabled>Choose a milestone or activity</option>
                      {data.targets.map((target) => (
                        <option key={`${target.kind}:${target.id}`} value={`${target.kind}:${target.id}`}>
                          {target.label}
                        </option>
                      ))}
                    </NativeSelect>
                  )}
                </Field>
              )}
              {single && state.fieldErrors.target ? <p className="text-sm text-red-700">{state.fieldErrors.target}</p> : null}
              <Field idPrefix="comment" name="body" label="Comment" state={state}>
                {(props) => <Textarea {...props} maxLength={2000} />}
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="isBlocker" className="h-4 w-4 accent-indigo-700" />
                This is a blocker (work cannot go ahead until it is resolved)
              </label>
            </>
          )}
        </ActionForm>
      )}
    </div>
  );
}
