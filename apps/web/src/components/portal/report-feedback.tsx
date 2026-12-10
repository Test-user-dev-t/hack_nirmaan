"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Send } from "lucide-react";
import { formatDate } from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { QuestionBadge } from "./report-list";
import type { IssuedReport } from "./types";

export function ReportFeedback({ reportId, thread, questionStatus }: {
  reportId: string;
  thread: IssuedReport["thread"];
  questionStatus: IssuedReport["questionStatus"];
}) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [question, setQuestion] = useState("");
  const [pendingAction, setPendingAction] = useState<"acknowledge" | "messages" | null>(null);
  const [refreshing, startTransition] = useTransition();
  const [failure, setFailure] = useState<{ action: "acknowledge" | "messages"; message: string } | null>(null);
  const busy = pendingAction !== null || refreshing;

  async function submit(event: FormEvent<HTMLFormElement>, action: "acknowledge" | "messages") {
    event.preventDefault();
    if (busy || (action === "messages" && !question.trim())) return;
    setFailure(null);
    setPendingAction(action);
    try {
      if (action === "acknowledge") {
        await apiPost(`/api/donor/reports/${reportId}/acknowledge`, { note: note.trim() || undefined });
        setNote("");
        toast.success("Report acknowledged.");
      } else {
        await apiPost(`/api/donor/reports/${reportId}/messages`, { body: question.trim() });
        setQuestion("");
        toast.success("Message sent to Nirmaan.");
      }
      startTransition(() => router.refresh());
    } catch (error) {
      setFailure({
        action,
        message: error instanceof ApiRequestError ? error.message : "We couldn’t send this. Try again.",
      });
    } finally {
      setPendingAction(null);
    }
  }

  return (
    <div className="space-y-5 print:hidden">
      <Card id="acknowledgement" tabIndex={-1} className="scroll-mt-6">
        <CardHeader actions={thread.acknowledgements.length ? <Badge variant="success">Acknowledged</Badge> : <Badge variant="warning">Awaiting acknowledgement</Badge>}>
          <CardTitle>Report acknowledgement</CardTitle>
        </CardHeader>
        <CardContent>
          {thread.acknowledgements.length ? (
            <ul className="space-y-2 text-sm text-slate-700" aria-live="polite">
              {thread.acknowledgements.map((ack, index) => (
                <li key={index} className="[overflow-wrap:anywhere]">
                  <p><strong>{ack.name}</strong> acknowledged this report on {formatDate(ack.createdAt)}.</p>
                  {ack.note ? <p>{ack.note}</p> : null}
                </li>
              ))}
            </ul>
          ) : (
            <form className="max-w-lg space-y-3" onSubmit={(event) => void submit(event, "acknowledge")}>
              <div className="space-y-1.5">
                <Label htmlFor="ack-note">Acknowledgement note (optional)</Label>
                <Input id="ack-note" maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} readOnly={busy} />
              </div>
              {failure?.action === "acknowledge" ? <Alert variant="error" role="alert">{failure.message}</Alert> : null}
              <Button type="submit" loading={pendingAction === "acknowledge"} disabled={busy}>
                <CheckCircle2 aria-hidden="true" /> Confirm report received
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
      <Card id="questions" tabIndex={-1} className="scroll-mt-6">
        <CardHeader actions={<QuestionBadge status={questionStatus} />}>
          <CardTitle>Questions for Nirmaan</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {thread.messages.length ? (
            <ol className="space-y-3" aria-label="Report conversation">
              {thread.messages.map((message) => (
                <li key={message.id} className={`rounded-lg border p-3 text-sm [overflow-wrap:anywhere] ${message.fromFunder ? "border-slate-200 bg-slate-50" : "border-indigo-200 bg-slate-50"}`}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <strong className="text-slate-900">{message.authorName}</strong>
                    <time dateTime={message.createdAt} className="text-xs text-slate-600">{formatDate(message.createdAt)}</time>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-slate-700">{message.body}</p>
                </li>
              ))}
            </ol>
          ) : <p className="text-sm text-slate-600">Send a question about this report and follow Nirmaan’s reply here.</p>}
          <form className="space-y-3" onSubmit={(event) => void submit(event, "messages")}>
            <div className="space-y-1.5">
              <Label htmlFor="report-question">{thread.messages.length ? "Write a follow-up" : "Ask a question"}</Label>
              <Textarea
                id="report-question"
                rows={3}
                required
                maxLength={2000}
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                readOnly={busy}
              />
            </div>
            {failure?.action === "messages" ? <Alert variant="error" role="alert">{failure.message}</Alert> : null}
            <Button type="submit" variant="outline" loading={pendingAction === "messages"} disabled={busy || !question.trim()}>
              <Send aria-hidden="true" /> Send message
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
