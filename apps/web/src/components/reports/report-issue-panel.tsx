"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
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
import { Label } from "@/components/ui/label";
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
  issuedAt: initialIssuedAt,
  canManage,
  threadPartnerId,
  onReplySaved,
}: {
  snapshotId: string;
  periodLabel: string;
  versionNo: number;
  issuedAt: string | null;
  canManage: boolean;
  threadPartnerId?: string;
  onReplySaved?: () => void;
}) {
  const router = useRouter();
  const [issued, setIssued] = useState<string | null>(null);
  const issuedAt = issued ?? initialIssuedAt;
  const refreshOnClose = useRef(false);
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
        threadPartnerId ? Promise.resolve(null) : apiGet<ReportIssueAudience>(`/api/reports/${snapshotId}/issue`),
        apiGet<{ threads: StaffThread[] }>(`/api/reports/${snapshotId}/threads`),
      ]);
      setAudience(aud);
      setThreads(threadPartnerId ? th.threads.filter((thread) => thread.partnerId === threadPartnerId) : th.threads);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not load funder sharing details.");
    } finally {
      setLoading(false);
    }
  }, [snapshotId, threadPartnerId]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  async function handleIssue(): Promise<void> {
    setIssuing(true);
    setError(null);
    try {
      const result = await apiPost<{ issuedAt: string }>(`/api/reports/${snapshotId}/issue`, {});
      setIssued(result.issuedAt);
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
      refreshOnClose.current = true;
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
        variant={threadPartnerId ? "default" : issuedAt ? "outline" : "secondary"}
        onClick={() => { setLoading(true); setError(null); setOpen(true); }}
      >
        {threadPartnerId ? (
          <><MessageSquare aria-hidden="true" /> Reply to funder</>
        ) : issuedAt ? (
          <>
            <MessageSquare aria-hidden="true" /> Issued · Funder Q&A
          </>
        ) : (
          <>
            <Send aria-hidden="true" /> Share with funder
          </>
        )}
      </Button>

      <Drawer open={open} onOpenChange={(next) => {
        if (!next && (issuing || replyingPartner)) return;
        setOpen(next);
        if (!next && refreshOnClose.current) {
          refreshOnClose.current = false;
          onReplySaved?.();
          router.refresh();
        }
      }}>
        <DrawerContent
          title={`Version ${versionNo} · ${threadPartnerId ? "Funder question" : "Funder distribution"}`}
          description={`${periodLabel} · Visible to active portal contacts of this project’s funders.`}
        >
        {loading ? (
          <p role="status" className="text-sm text-slate-600">Loading funder details…</p>
        ) : (
          <div className="space-y-6">
            {error ? <div className="space-y-2"><p role="alert" className="text-sm text-red-700">{error}</p>
              <Button type="button" size="sm" variant="outline" onClick={() => void load()}>Reload funder details</Button>
            </div> : null}

            {!threadPartnerId ? <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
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

              {!issuedAt && audience ? (
                <Button type="button" loading={issuing} onClick={() => void handleIssue()}>
                  <Send aria-hidden="true" /> Issue snapshot to funder portal
                </Button>
              ) : null}
              {issuedAt && threads.length ? (
                <ul className="space-y-1 text-sm">
                  {threads.map((thread) => (
                    <li key={thread.partnerId}>
                      <Link href={`/partners/${encodeURIComponent(thread.partnerId)}#funder-timeline`}
                        className="text-indigo-700 underline">Funder timeline for {thread.funderName}</Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section> : null}

            <section className="space-y-4">
              <h3 className="text-sm font-semibold text-slate-900">Funder acknowledgements & Q&A</h3>
              {!issuedAt ? (
                <p className="text-xs text-slate-500">Issue this report above before funders can acknowledge or ask questions.</p>
              ) : threads.length === 0 ? (
                <p className="text-xs text-slate-500">No funder conversations yet.</p>
              ) : (
                threads.map((thread) => (
                  <div key={thread.partnerId} className="space-y-3 rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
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
                            <p className="mt-0.5 text-slate-700 whitespace-pre-wrap break-words">{m.body}</p>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-slate-500">No questions from this funder.</p>
                    )}

                    <div className="space-y-2 border-t border-slate-100 pt-2">
                      <Label htmlFor={`reply-${snapshotId}-${thread.partnerId}`}>Reply to {thread.funderName}</Label>
                      <Textarea
                        id={`reply-${snapshotId}-${thread.partnerId}`}
                        rows={2}
                        maxLength={2000}
                        value={replyText[thread.partnerId] ?? ""}
                        onChange={(e) => setReplyText((prev) => ({ ...prev, [thread.partnerId]: e.target.value }))}
                        placeholder={`Reply to ${thread.funderName}...`}
                      />
                      <Button
                        type="button"
                        size="sm"
                        disabled={replyingPartner !== null || !(replyText[thread.partnerId] ?? "").trim()}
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
