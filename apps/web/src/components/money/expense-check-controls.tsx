"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileWarning } from "lucide-react";
import { apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";

/** Maker-checker bill verification control for recorded spending entries. */
export function ExpenseCheckControls({
  projectId,
  expenseId,
  hasDecision,
}: {
  projectId: string;
  expenseId: string;
  hasDecision: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"VERIFIED" | "QUERIED" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submitCheck(decision: "VERIFIED" | "QUERIED"): Promise<void> {
    setError(null);
    if (decision === "QUERIED" && !note.trim()) {
      setError("Say what needs to be clarified or corrected on this bill.");
      return;
    }
    setBusy(decision);
    try {
      await apiPost(`/api/projects/${projectId}/money/expenses/${expenseId}/checks`, {
        decision,
        note: note.trim() || null,
      });
      toast.success(decision === "VERIFIED" ? "Expense bill verified." : "Query raised against expense.");
      setOpen(false);
      setNote("");
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not record check.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-2 text-right">
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy !== null}
          loading={busy === "VERIFIED"}
          onClick={() => void submitCheck("VERIFIED")}
        >
          <CheckCircle2 aria-hidden="true" /> {hasDecision ? "Re-verify" : "Verify bill"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={busy !== null}
          onClick={() => setOpen((v) => !v)}
        >
          <FileWarning aria-hidden="true" /> Query
        </Button>
      </div>
      {open ? (
        <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-left">
          <Label htmlFor={`exp-note-${expenseId}`}>Query note (required to flag a bill)</Label>
          <div className="mt-1.5 flex gap-2">
            <Input
              id={`exp-note-${expenseId}`}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Attach GST invoice / date mismatch"
              maxLength={2000}
            />
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={busy !== null}
              loading={busy === "QUERIED"}
              onClick={() => void submitCheck("QUERIED")}
            >
              Flag
            </Button>
          </div>
          {error ? <p role="alert" className="mt-1.5 text-xs text-red-700">{error}</p> : null}
        </div>
      ) : error ? (
        <p role="alert" className="text-xs text-red-700">{error}</p>
      ) : null}
    </div>
  );
}
