"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, MessageSquare, Send, ShieldCheck } from "lucide-react";
import {
  formatDate,
  type ReportIssueAudience,
  type ReportThread,
} from "@nirman/shared";
import { apiGet, apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";

interface StaffThread extends ReportThread {
  partnerId: string;
}

/**
 * Allows Partnership Managers & Admins to preview the donor audience, issue a report snapshot,
 * and answer donor Q&A threads per funder.
 */
export function ReportIssueControls({
  snapshotId,
  periodLabel,
  versionNo,
  issuedAt,
  canManage,
}: {
  snapshotId: string;
  periodLabel: string;
  versionNo: number;
  issuedAt: string | null;
  canManage: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [audience, setAudience] = useState<ReportIssueAudience | null>(null);
  const [threads, setThreads] = useState<StaffThread[]>([]);
  const [loading, setLoading] = useState(false);
  const [issuing, setIssuing] = useState(false);
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  const [replyingPartner, setReplyingPartner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      const [aud, th] = await Promise.all([
        apiGet<ReportIssueAudience>(`/api/reports/${snapshotId}/issue`),
        apiGet<{ threads: StaffThread[] }>(`/api/reports/${snapshotId}/threads`),
      ]);
      setAudience(aud);
      setThreads(th.threads);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not load funder sharing details.");
    } finally {
      setLoading(false);
    }
  }, [snapshotId]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  async function handleIssue(): Promise<void> {
    setIssuing(true);
    setError(null);
    try {
      await apiPost(`/api/reports/${snapshotId}/issue`, {});
      toast.success("Report issued to funder portal contacts.");
      await load();
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not issue report.");
    } finally {
      setIssuing(false);
    }
  }

  async function handleReply(partnerId: string): Promise<void> {
    const body = (replyText[partnerId] ?? "").trim();
    if (!body) return;
    setReplyingPartner(partnerId);
    setError(null);
    try {
      await apiPost(`/api/reports/${snapshotId}/replies`, { partnerId, body });
      toast.success("Reply sent to funder thread.");
      setReplyText((prev) => ({ ...prev, [partnerId]: "" }));
      await load();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not send reply.");
    } finally {
      setReplyingPartner(null);
    }
  }

  if (!canManage) {
    return issuedAt ? (
      <Badge variant="success">
        <ShieldCheck aria-hidden="true" /> Issued {formatDate(issuedAt)}
      </Badge>
    ) : (
      <Badge variant="outline">Internal draft</Badge>
    );
  }

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant={issuedAt ? "outline" : "secondary"}
        onClick={() => setOpen(true)}
      >
        {issuedAt ? (
          <>
            <MessageSquare aria-hidden="true" /> Issued · Funder Q&A
          </>
        ) : (
          <>
            <Send aria-hidden="true" /> Share with funder
          </>
        )}
      </Button>

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent
          title={`Version ${versionNo} · Funder distribution`}
          description={`${periodLabel} · Shared only with authorized active partner contacts.`}
        >
        {loading ? (
          <p className="text-sm text-slate-500">Loading audience & threads...</p>
        ) : (
          <div className="space-y-6">
            {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}

            <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">Distribution status</h3>
                {issuedAt ? (
                  <Badge variant="success">Issued {formatDate(issuedAt)}</Badge>
                ) : (
                  <Badge variant="warning">Not yet issued</Badge>
                )}
              </div>

              {audience?.partners.length ? (
                <ul className="space-y-2 text-xs text-slate-600">
                  {audience.partners.map((p) => (
                    <li key={p.name}>
                      <span className="font-semibold text-slate-900">{p.name}:</span>{" "}
                      {p.contacts.length
                        ? p.contacts.map((c) => `${c.name} (${c.email})`).join(", ")
                        : "No active portal contacts yet (add via Admin > People)."}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-500">No funding grants are linked to this project.</p>
              )}

              {!issuedAt ? (
                <Button type="button" loading={issuing} onClick={() => void handleIssue()}>
                  <Send aria-hidden="true" /> Issue snapshot to funder portal
                </Button>
              ) : null}
            </section>

            <section className="space-y-4">
              <h3 className="text-sm font-semibold text-slate-900">Funder acknowledgements & Q&A</h3>
              {!issuedAt ? (
                <p className="text-xs text-slate-500">Issue this report above before funders can acknowledge or ask questions.</p>
              ) : threads.length === 0 ? (
                <p className="text-xs text-slate-500">No funder conversations yet.</p>
              ) : (
                threads.map((thread) => (
                  <div key={thread.partnerId} className="space-y-3 rounded-xl border border-slate-200 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900">{thread.funderName}</p>
                      {thread.acknowledgements.length > 0 ? (
                        <Badge variant="success">
                          <CheckCircle2 aria-hidden="true" /> Acknowledged ({thread.acknowledgements.length})
                        </Badge>
                      ) : (
                        <Badge variant="secondary">Awaiting acknowledgement</Badge>
                      )}
                    </div>

                    {thread.acknowledgements.map((ack, idx) => (
                      <p key={`${ack.name}-${idx}`} className="text-xs text-emerald-700">
                        {ack.name} acknowledged on {formatDate(ack.createdAt)}
                        {ack.note ? `: “${ack.note}”` : ""}
                      </p>
                    ))}

                    {thread.messages.length > 0 ? (
                      <ul className="space-y-2 border-t border-slate-100 pt-2">
                        {thread.messages.map((m) => (
                          <li key={m.id} className="rounded-lg bg-slate-50 p-2.5 text-xs">
                            <p className="font-semibold text-slate-900">
                              {m.fromFunder ? thread.funderName : "Nirmaan team"} · {formatDate(m.createdAt)}
                            </p>
                            <p className="mt-0.5 text-slate-700 whitespace-pre-wrap">{m.body}</p>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-slate-500">No questions from this funder.</p>
                    )}

                    <div className="space-y-2 border-t border-slate-100 pt-2">
                      <Textarea
                        rows={2}
                        value={replyText[thread.partnerId] ?? ""}
                        onChange={(e) => setReplyText((prev) => ({ ...prev, [thread.partnerId]: e.target.value }))}
                        placeholder={`Reply to ${thread.funderName}...`}
                        aria-label={`Reply to ${thread.funderName}`}
                      />
                      <Button
                        type="button"
                        size="sm"
                        loading={replyingPartner === thread.partnerId}
                        onClick={() => void handleReply(thread.partnerId)}
                      >
                        Send reply
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </section>
          </div>
        )}
        </DrawerContent>
      </Drawer>
    </>
  );
}
