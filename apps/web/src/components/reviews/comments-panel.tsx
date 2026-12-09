"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, MessageSquare } from "lucide-react";
import { formatDate, type CommentsResponse } from "@nirman/shared";
import { ActionForm, Field } from "@/components/projects/form-parts";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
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
    <div className="space-y-2">
      <Button type="button" variant="outline" size="sm" onClick={resolve} loading={busy}>
        {busy ? "Resolving..." : "Mark resolved"}
      </Button>
      {error ? <Alert variant="error" role="alert">{error}</Alert> : null}
    </div>
  );
}

/** Comments and blockers, with a form to add one. Every project member may comment and resolve. */
export function CommentsPanel({ projectId, data, canComment }: { projectId: string; data: CommentsResponse; canComment: boolean }) {
  const single = data.targets.length === 1 ? data.targets[0] : null;
  return (
    <div className="space-y-5">
      {data.comments.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="No comments yet"
          description={canComment ? (
            data.targets.length === 0
              ? "Add a milestone first, then you can comment on it."
              : "Start a discussion or flag a blocker below."
          ) : undefined}
        />
      ) : (
        <ul className="space-y-3">
          {data.comments.map((comment) => (
            <li key={comment.id} className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/40 p-3.5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {comment.isBlocker ? (
                    <Badge variant={comment.resolvedAt ? "secondary" : "danger"}>
                      {comment.resolvedAt ? (
                        <CheckCircle2 aria-hidden="true" />
                      ) : (
                        <AlertTriangle aria-hidden="true" />
                      )}
                      {comment.resolvedAt ? "Blocker (resolved)" : "Blocker"}
                    </Badge>
                  ) : null}
                  {!single ? <span className="font-medium text-slate-700">{comment.target.label}</span> : null}
                </div>
                <span className="text-xs text-slate-500 tabular-nums">
                  {comment.authorName}, {formatDate(comment.createdAt)}
                </span>
              </div>
              <p className="whitespace-pre-wrap break-words text-slate-800">{comment.body}</p>
              {comment.resolvedAt ? (
                <p className="text-xs text-slate-500">
                  Resolved by {comment.resolvedByName}, {formatDate(comment.resolvedAt)}
                </p>
              ) : canComment ? (
                <ResolveButton projectId={projectId} commentId={comment.id} />
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {canComment && (data.targets.length === 0 ? (
        data.comments.length > 0 ? (
          <p className="text-sm text-slate-600">Add a milestone first, then you can comment on it.</p>
        ) : null
      ) : (
        <div className="border-t border-slate-200 pt-4">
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
                {single && state.fieldErrors.target ? <p className="text-sm text-indigo-700">{state.fieldErrors.target}</p> : null}
                <Field idPrefix="comment" name="body" label="Comment" state={state}>
                  {(props) => <Textarea {...props} maxLength={2000} />}
                </Field>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" name="isBlocker" className="h-4 w-4 accent-indigo-600" />
                  This is a blocker (work cannot go ahead until it is resolved)
                </label>
              </>
            )}
          </ActionForm>
        </div>
      ))}
    </div>
  );
}
