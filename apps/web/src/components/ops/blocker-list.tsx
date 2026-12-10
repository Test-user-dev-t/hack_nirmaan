"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatDate } from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import type { OperationsProject } from "./work-types";

type Blocker = OperationsProject["blockers"][number] & { projectId: string; projectName?: string };

function BlockerRow({ blocker }: { blocker: Blocker }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [resolved, setResolved] = useState(false);
  const [error, setError] = useState("");

  async function resolve() {
    setSaving(true);
    setError("");
    try {
      await apiPost(`/api/projects/${blocker.projectId}/comments/${blocker.id}/resolve`);
      setResolved(true);
      toast.success("Blocker resolved");
      router.refresh();
    } catch (problem) {
      setError(problem instanceof ApiRequestError ? problem.message : "Could not resolve the blocker. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-stone-200 bg-white p-3 sm:p-4">
      <div className="min-w-0 flex-1 basis-48 space-y-1">
        <p className="whitespace-pre-wrap break-words text-sm font-medium text-slate-900">{blocker.body}</p>
        <p className="text-sm text-slate-600">
          {[blocker.projectName, blocker.site, blocker.author, formatDate(blocker.raisedAt)].filter(Boolean).join(" · ")}
        </p>
        {error ? <Alert variant="error" role="alert">{error}</Alert> : null}
      </div>
      <Button type="button" variant="outline" size="sm" disabled={resolved} loading={saving} onClick={() => void resolve()}>
        {resolved ? "Resolved" : "Resolve blocker"}
      </Button>
    </li>
  );
}

export function BlockerList({ blockers }: { blockers: Blocker[] }) {
  return <ul className="space-y-2">{blockers.map((blocker) => <BlockerRow key={blocker.id} blocker={blocker} />)}</ul>;
}
