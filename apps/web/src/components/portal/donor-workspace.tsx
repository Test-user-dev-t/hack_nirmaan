"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  Building2,
  CheckCircle2,
  Download,
  FileText,
  Lock,
  MessageSquare,
  Send,
} from "lucide-react";
import {
  DONOR_AGGREGATION_TEXT,
  DONOR_STANDING_LINE,
  formatDate,
  type DonorOverview,
  type DonorProjectDetail,
  type DonorReportItem,
  type ReportThread,
} from "@nirman/shared";
import { apiGet, apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { formatInr } from "@/lib/format";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MoneyComparisonBar } from "@/components/ui/money-bar";
import { PageHeader } from "@/components/ui/page-header";
import { Textarea } from "@/components/ui/textarea";
import { ViewSwitcher } from "@/components/ui/view-switcher";
import { toast } from "@/components/ui/toast";

type PortalView = "overview" | "reports";

/** Editorial read-only CSR Funder Portal backed by /api/donor/*. */
export function DonorWorkspace({
  overview,
  reports,
}: {
  overview: DonorOverview;
  reports: DonorReportItem[];
}) {
  const router = useRouter();
  const [view, setView] = useState<PortalView>("overview");
  const [projectDetail, setProjectDetail] = useState<DonorProjectDetail | null>(null);
  const [loadingProject, setLoadingProject] = useState(false);

  const [threadReport, setThreadReport] = useState<DonorReportItem | null>(null);
  const [thread, setThread] = useState<ReportThread | null>(null);
  const [loadingThread, setLoadingThread] = useState(false);
  const [ackNote, setAckNote] = useState("");
  const [msgBody, setMsgBody] = useState("");
  const [threadError, setThreadError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function openProject(projectId: string): Promise<void> {
    setLoadingProject(true);
    try {
      const res = await apiGet<{ project: DonorProjectDetail }>(`/api/donor/projects/${projectId}`);
      setProjectDetail(res.project);
    } finally {
      setLoadingProject(false);
    }
  }

  async function openThread(report: DonorReportItem): Promise<void> {
    setThreadReport(report);
    setThread(null);
    setThreadError(null);
    setAckNote("");
    setMsgBody("");
    setLoadingThread(true);
    try {
      const res = await apiGet<{ thread: ReportThread }>(`/api/donor/reports/${report.id}/thread`);
      setThread(res.thread);
    } catch {
      setThreadError("Could not load conversation.");
    } finally {
      setLoadingThread(false);
    }
  }

  async function acknowledge(reportId: string): Promise<void> {
    setSending(true);
    setThreadError(null);
    try {
      await apiPost(`/api/donor/reports/${reportId}/acknowledge`, { note: ackNote.trim() || undefined });
      toast.success("Confirmed receipt of report.");
      await openThread(threadReport!);
      router.refresh();
    } catch (err) {
      setThreadError(err instanceof ApiRequestError ? err.message : "Could not record acknowledgement.");
    } finally {
      setSending(false);
    }
  }

  async function sendQuestion(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    if (!threadReport || !msgBody.trim()) return;
    setSending(true);
    setThreadError(null);
    try {
      await apiPost(`/api/donor/reports/${threadReport.id}/messages`, { body: msgBody.trim() });
      setMsgBody("");
      toast.success("Question sent to Nirmaan team.");
      await openThread(threadReport);
      router.refresh();
    } catch (err) {
      setThreadError(err instanceof ApiRequestError ? err.message : "Could not send message.");
    } finally {
      setSending(false);
    }
  }

  const partnerLabel = overview.partners.map((p) => p.name).join(" & ");

  return (
    <div className="space-y-6">
      <PageHeader
        title={partnerLabel || "Funder portal"}
        description={
          <>
            {overview.grantCount} active grant{overview.grantCount === 1 ? "" : "s"} across {overview.projectCount} funded{" "}
            {overview.projectCount === 1 ? "project" : "projects"}
            {overview.lastVerifiedOn ? ` · Last verified ${formatDate(overview.lastVerifiedOn)}` : ""}
          </>
        }
        meta={
          overview.canSeeFinancials ? (
            <Badge variant="success"><BadgeCheck aria-hidden="true" /> Financial figures enabled</Badge>
          ) : (
            <Badge variant="secondary"><Lock aria-hidden="true" /> Impact-only view</Badge>
          )
        }
      />

      <Alert variant="info" title="Verified impact figures only">
        {DONOR_STANDING_LINE}
      </Alert>

      <ViewSwitcher<PortalView>
        label="Portal sections"
        value={view}
        onChange={setView}
        options={[
          { value: "overview", label: "Grants & projects", icon: Building2, count: overview.projectCount },
          { value: "reports", label: "Issued reports", icon: FileText, count: reports.length },
        ]}
      />

      {view === "overview" ? (
        <div className="space-y-5">
          {overview.grants.length === 0 ? (
            <EmptyState icon={Building2} title="No funded projects yet" description="Active grants and funded projects will appear here once linked." />
          ) : (
            overview.grants.map((grant) => (
              <Card key={grant.id}>
                <CardHeader
                  actions={
                    grant.amountCommitted ? (
                      <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-semibold text-slate-900 tabular-nums">
                        {formatInr(grant.amountCommitted, grant.currency)}
                      </span>
                    ) : null
                  }
                >
                  <CardTitle>{grant.title}</CardTitle>
                  <CardDescription>
                    {formatDate(grant.startDate)}
                    {grant.endDate ? ` to ${formatDate(grant.endDate)}` : ""}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {grant.projects.map((p) => {
                      const pct =
                        p.lead?.target && Number(p.lead.target) > 0
                          ? Math.min(100, Math.round((Number(p.lead.achieved) / Number(p.lead.target)) * 100))
                          : null;
                      return (
                        <li key={p.id} className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5">
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="font-medium text-slate-900">{p.name}</p>
                            <p className="text-xs text-slate-500">
                              {p.location ?? "India"}
                              {p.lastVerifiedOn ? ` · Verified ${formatDate(p.lastVerifiedOn)}` : ""}
                            </p>
                            {p.lead ? (
                              <p className="text-xs text-slate-700 tabular-nums">
                                <span className="font-medium">{p.lead.name}:</span> {p.lead.achieved}
                                {p.lead.target ? ` / ${p.lead.target} ${p.lead.unit}` : ` ${p.lead.unit}`}
                                {pct !== null ? ` (${pct}%)` : ""}
                              </p>
                            ) : null}
                          </div>
                          <Button type="button" variant="outline" size="sm" onClick={() => void openProject(p.id)}>
                            Inspect impact
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      ) : null}

      {view === "reports" ? (
        <div className="space-y-4">
          {reports.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No reports issued yet"
              description="Once Nirmaan finalises and issues a donor report snapshot, you can download it and respond here."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {reports.map((r) => (
                <Card key={r.id}>
                  <CardHeader
                    actions={
                      r.acknowledgedAt ? (
                        <Badge variant="success"><CheckCircle2 aria-hidden="true" /> Acknowledged</Badge>
                      ) : (
                        <Badge variant="warning">Awaiting confirmation</Badge>
                      )
                    }
                  >
                    <CardTitle>{r.projectName}</CardTitle>
                    <CardDescription>
                      Version {r.versionNo} · {formatDate(r.periodStart)} to {formatDate(r.periodEnd)} · Issued {formatDate(r.issuedOn)}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-wrap items-center gap-2">
                    <a
                      href={`/api/donor/reports/${r.id}/download?format=pdf`}
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      <Download aria-hidden="true" /> Download PDF
                    </a>
                    <a
                      href={`/api/donor/reports/${r.id}/download?format=xlsx`}
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      <Download aria-hidden="true" /> Download Excel
                    </a>
                    <Button type="button" size="sm" onClick={() => void openThread(r)}>
                      <MessageSquare aria-hidden="true" />
                      Confirm &amp; Q&amp;A ({r.messageCount})
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : null}

      <Drawer open={loadingProject || projectDetail !== null} onOpenChange={(o) => !o && setProjectDetail(null)}>
        <DrawerContent
          title={projectDetail?.name ?? "Loading project..."}
          description={projectDetail ? `${projectDetail.location ?? "India"} · ${formatDate(projectDetail.startDate)} to ${formatDate(projectDetail.endDate)}` : undefined}
        >
          {loadingProject && !projectDetail ? (
            <p className="text-sm text-slate-500">Loading verified project figures...</p>
          ) : projectDetail ? (
            <div className="space-y-6 text-sm">
              {projectDetail.description ? <p className="text-slate-600">{projectDetail.description}</p> : null}

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Verified indicators</h3>
                <ul className="mt-2 space-y-3">
                  {projectDetail.indicators.map((ind) => {
                    const pct = ind.target && Number(ind.target) > 0 ? Math.min(100, Math.round((Number(ind.achieved) / Number(ind.target)) * 100)) : 0;
                    return (
                      <li key={ind.id} className="rounded-lg border border-slate-200 p-3">
                        <div className="flex justify-between gap-2">
                          <span className="font-medium text-slate-900">{ind.name}</span>
                          <span className="font-semibold tabular-nums text-slate-900">
                            {ind.achieved}{ind.target ? ` / ${ind.target}` : ""} {ind.unit}
                          </span>
                        </div>
                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-indigo-600" style={{ width: `${pct}%` }} />
                        </div>
                        <p className="mt-1.5 text-xs text-slate-500">
                          {DONOR_AGGREGATION_TEXT[ind.aggregation]}
                          {ind.provenance.verifiedOn ? ` · Last verified ${formatDate(ind.provenance.verifiedOn)}` : ""}
                          {ind.provenance.photoCount > 0 ? ` · ${ind.provenance.photoCount} consented photos` : ""}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {projectDetail.money ? (
                <div>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Financial utilisation</h3>
                  <MoneyComparisonBar
                    allocated={projectDetail.money.allocated}
                    received={projectDetail.money.received}
                    spent={projectDetail.money.spent}
                    currency={projectDetail.money.currency}
                  />
                </div>
              ) : null}

              {projectDetail.milestones.length > 0 ? (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Milestones</h3>
                  <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {projectDetail.milestones.map((m, i) => (
                      <li key={i} className="flex items-center justify-between gap-2 px-3 py-2.5">
                        <div>
                          <p className="font-medium text-slate-900">{m.title}</p>
                          <p className="text-xs text-slate-500">
                            Due {formatDate(m.targetDate)} · {m.activitiesCompleted}/{m.activitiesTotal} activities completed
                          </p>
                        </div>
                        <Badge variant={m.done ? "success" : "secondary"}>{m.done ? "Done" : "In progress"}</Badge>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {projectDetail.photos.length > 0 ? (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Consented field photos</h3>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {projectDetail.photos.map((photo) => (
                      <figure key={photo.id} className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={photo.url} alt={photo.caption} className="h-28 w-full object-cover" />
                        <figcaption className="px-2 py-1 text-[11px] text-slate-600">{formatDate(photo.date)}</figcaption>
                      </figure>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </DrawerContent>
      </Drawer>

      <Drawer open={threadReport !== null} onOpenChange={(o) => !o && setThreadReport(null)}>
        {threadReport ? (
          <DrawerContent
            title={`${threadReport.projectName} · Report v${threadReport.versionNo}`}
            description={`${formatDate(threadReport.periodStart)} to ${formatDate(threadReport.periodEnd)}`}
          >
            {loadingThread ? (
              <p className="text-sm text-slate-500">Loading report conversation...</p>
            ) : thread ? (
              <div className="space-y-5 text-sm">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <p className="font-medium text-slate-900">Report acknowledgement</p>
                  {thread.acknowledgements.length > 0 ? (
                    <ul className="mt-2 space-y-1 text-xs text-slate-600">
                      {thread.acknowledgements.map((ack, i) => (
                        <li key={i}>
                          Confirmed by <strong className="text-slate-900">{ack.name}</strong> on {formatDate(ack.createdAt)}
                          {ack.note ? ` — "${ack.note}"` : ""}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="mt-2 space-y-2">
                      <Input
                        placeholder="Optional confirmation note..."
                        value={ackNote}
                        onChange={(e) => setAckNote(e.target.value)}
                      />
                      <Button type="button" size="sm" loading={sending} onClick={() => void acknowledge(threadReport.id)}>
                        <CheckCircle2 aria-hidden="true" /> Confirm report received
                      </Button>
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Questions with Nirmaan team
                  </h3>
                  {thread.messages.length === 0 ? (
                    <p className="text-xs text-slate-500">No messages yet. Ask a question about targets, photos, or outcomes below.</p>
                  ) : (
                    <ul className="space-y-2.5">
                      {thread.messages.map((m) => (
                        <li
                          key={m.id}
                          className={`rounded-lg border p-3 ${m.fromFunder ? "border-indigo-200 bg-indigo-50/40" : "border-slate-200 bg-white"}`}
                        >
                          <div className="flex justify-between text-xs">
                            <span className="font-semibold text-slate-900">{m.authorName}</span>
                            <span className="text-slate-400">{formatDate(m.createdAt)}</span>
                          </div>
                          <p className="mt-1 text-slate-700">{m.body}</p>
                        </li>
                      ))}
                    </ul>
                  )}

                  <form onSubmit={sendQuestion} className="space-y-2 border-t border-slate-100 pt-3">
                    <Label htmlFor="donor-question">Ask a question</Label>
                    <Textarea
                      id="donor-question"
                      rows={3}
                      value={msgBody}
                      onChange={(e) => setMsgBody(e.target.value)}
                      placeholder="Write a question for the Nirmaan team..."
                    />
                    {threadError ? <p role="alert" className="text-xs text-red-700">{threadError}</p> : null}
                    <Button type="submit" size="sm" loading={sending}>
                      <Send aria-hidden="true" /> Send message
                    </Button>
                  </form>
                </div>
              </div>
            ) : (
              <p className="text-sm text-red-700">{threadError ?? "Unable to load thread."}</p>
            )}
          </DrawerContent>
        ) : null}
      </Drawer>
    </div>
  );
}
