"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, Download, FileText, FolderKanban, MessageSquare, ShieldCheck, X } from "lucide-react";
import {
  DONOR_AGGREGATION_TEXT,
  DONOR_STANDING_LINE,
  type DonorOverview,
  type DonorProjectDetail,
  type DonorReportItem,
  type ReportThread,
} from "@nirman/shared";
import { apiGet, apiPost } from "@/lib/api-client";
import { formatCount } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";

export function DonorPortal({
  overview,
  initialReports,
}: {
  overview: DonorOverview;
  initialReports: DonorReportItem[];
}) {
  const router = useRouter();
  const [reports, setReports] = useState<DonorReportItem[]>(initialReports);
  const [selectedProject, setSelectedProject] = useState<DonorProjectDetail | null>(null);
  const [loadingProject, setLoadingProject] = useState(false);

  const [activeReport, setActiveReport] = useState<DonorReportItem | null>(null);
  const [thread, setThread] = useState<ReportThread | null>(null);
  const [messageBody, setMessageBody] = useState("");
  const [sending, setSending] = useState(false);

  async function openProject(projectId: string): Promise<void> {
    setLoadingProject(true);
    try {
      const res = await apiGet<{ project: DonorProjectDetail }>(`/api/donor/projects/${projectId}`);
      setSelectedProject(res.project);
    } catch (e) {
      toast.error("Could not load project", e instanceof Error ? e.message : "Try again.");
    } finally {
      setLoadingProject(false);
    }
  }

  async function openReport(report: DonorReportItem): Promise<void> {
    setActiveReport(report);
    setThread(null);
    try {
      const data = await apiGet<ReportThread>(`/api/donor/reports/${report.id}/thread`);
      setThread(data);
    } catch (e) {
      toast.error("Could not load thread", e instanceof Error ? e.message : "Try again.");
    }
  }

  async function refreshReports(): Promise<void> {
    const res = await apiGet<{ reports: DonorReportItem[] }>("/api/donor/reports?limit=50");
    setReports(res.reports);
    router.refresh();
  }

  async function acknowledge(snapshotId: string): Promise<void> {
    setSending(true);
    try {
      await apiPost(`/api/donor/reports/${snapshotId}/acknowledge`, {});
      toast.success("Receipt acknowledged");
      await refreshReports();
      if (activeReport?.id === snapshotId) {
        const nextThread = await apiGet<ReportThread>(`/api/donor/reports/${snapshotId}/thread`);
        setThread(nextThread);
        setActiveReport((prev) => (prev ? { ...prev, acknowledgedAt: new Date().toISOString() } : prev));
      }
    } catch (e) {
      toast.error("Could not acknowledge", e instanceof Error ? e.message : "Try again.");
    } finally {
      setSending(false);
    }
  }

  async function sendQuestion(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!activeReport || !messageBody.trim()) return;
    setSending(true);
    try {
      await apiPost(`/api/donor/reports/${activeReport.id}/messages`, { body: messageBody.trim() });
      setMessageBody("");
      const nextThread = await apiGet<ReportThread>(`/api/donor/reports/${activeReport.id}/thread`);
      setThread(nextThread);
      await refreshReports();
      toast.success("Question sent to Nirmaan team");
    } catch (e) {
      toast.error("Could not send message", e instanceof Error ? e.message : "Try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="FUNDER PORTAL"
        title="Your impact"
        description={overview.partners.map((p) => p.name).join(" · ") || "Verified reporting workspace"}
      />

      <div className="rounded-xl border border-line border-t-[3px] border-t-brand bg-surface p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-ink">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Institutional record
            </p>
            <h2 className="font-serif text-2xl font-normal text-ink sm:text-3xl">
              Progress, with accountability.
            </h2>
            <p className="max-w-2xl text-sm text-ink-3">{DONOR_STANDING_LINE}</p>
          </div>
          <div className="flex gap-6 border-l border-line pl-6">
            <div>
              <p className="text-xs text-ink-3">Grants</p>
              <p className="figures text-3xl font-semibold text-ink">{formatCount(overview.grantCount)}</p>
            </div>
            <div>
              <p className="text-xs text-ink-3">Issued reports</p>
              <p className="figures text-3xl font-semibold text-brand-ink">{formatCount(reports.length)}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FolderKanban className="h-4 w-4 text-brand-ink" aria-hidden="true" />
              Funded grants &amp; projects
            </CardTitle>
            <CardDescription>
              Select any project to view verified KPIs, milestones, and consented photos.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {overview.grants.length === 0 ? (
              <p className="text-sm text-ink-3">No funded grants linked yet.</p>
            ) : (
              overview.grants.map((grant) => (
                <div key={grant.id} className="rounded-lg border border-line p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-medium text-ink">{grant.title}</h3>
                    <Badge variant="secondary">
                      {grant.amountCommitted ? `${grant.currency} ${grant.amountCommitted}` : "Financials restricted"}
                    </Badge>
                  </div>
                  <ul className="mt-3 space-y-2">
                    {grant.projects.map((p) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          onClick={() => void openProject(p.id)}
                          className="flex w-full items-center justify-between rounded-md border border-line bg-surface-2/40 px-3 py-2 text-left text-sm transition-colors hover:bg-surface-2"
                        >
                          <div>
                            <p className="font-medium text-ink">{p.name}</p>
                            {p.lead ? (
                              <p className="text-xs text-ink-3">
                                {p.lead.name}: {p.lead.achieved}
                                {p.lead.target ? ` / ${p.lead.target}` : ""} {p.lead.unit}
                              </p>
                            ) : null}
                          </div>
                          <span className="text-xs font-medium text-brand-ink">Inspect →</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-brand-ink" aria-hidden="true" />
              Issued reports ({reports.length})
            </CardTitle>
            <CardDescription>Frozen snapshots issued to your organisation.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {reports.length === 0 ? (
              <p className="text-sm text-ink-3">No reports have been issued yet.</p>
            ) : (
              reports.map((r) => (
                <div key={r.id} className="rounded-lg border border-line p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-ink">
                        {r.projectName} · v{r.versionNo}
                      </p>
                      <p className="text-xs text-ink-3">
                        Period {r.periodStart} → {r.periodEnd} · Issued {r.issuedOn}
                      </p>
                    </div>
                    <Badge variant={r.acknowledgedAt ? "success" : "warning"}>
                      {r.acknowledgedAt ? "Acknowledged" : "Awaiting acknowledgement"}
                    </Badge>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <a
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                      href={`/api/donor/reports/${r.id}/download?format=pdf`}
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      PDF
                    </a>
                    <a
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                      href={`/api/donor/reports/${r.id}/download?format=xlsx`}
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Excel
                    </a>
                    <Button size="sm" variant="outline" onClick={() => void openReport(r)}>
                      <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                      Thread ({r.messageCount})
                    </Button>
                    {!r.acknowledgedAt ? (
                      <Button size="sm" onClick={() => void acknowledge(r.id)} disabled={sending}>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Acknowledge
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {loadingProject ? (
        <Card>
          <CardContent className="py-6 text-sm text-ink-3">Loading verified project details…</CardContent>
        </Card>
      ) : selectedProject ? (
        <Card>
          <CardHeader
            actions={
              <Button size="sm" variant="outline" onClick={() => setSelectedProject(null)}>
                <X className="h-4 w-4" aria-hidden="true" /> Close
              </Button>
            }
          >
            <CardTitle>{selectedProject.name}</CardTitle>
            <CardDescription>
              {selectedProject.location ? `${selectedProject.location} · ` : ""}
              {selectedProject.startDate} → {selectedProject.endDate}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {selectedProject.money ? (
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-line p-3">
                  <p className="text-xs text-ink-3">Allocated</p>
                  <p className="figures text-lg font-semibold text-ink">
                    {selectedProject.money.currency} {selectedProject.money.allocated}
                  </p>
                </div>
                <div className="rounded-lg border border-line p-3">
                  <p className="text-xs text-ink-3">Received</p>
                  <p className="figures text-lg font-semibold text-ink">
                    {selectedProject.money.currency} {selectedProject.money.received}
                  </p>
                </div>
                <div className="rounded-lg border border-line p-3">
                  <p className="text-xs text-ink-3">Verified spent</p>
                  <p className="figures text-lg font-semibold text-ink">
                    {selectedProject.money.currency} {selectedProject.money.spent}
                  </p>
                </div>
              </div>
            ) : null}

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-ink">Verified indicators</h3>
                {selectedProject.indicators.map((ind) => (
                  <div key={ind.id} className="rounded-lg border border-line p-3 text-sm">
                    <div className="flex justify-between gap-2">
                      <span className="font-medium text-ink">{ind.name}</span>
                      <span className="figures font-semibold text-brand-ink">
                        {ind.achieved} {ind.target ? `/ ${ind.target}` : ""} {ind.unit}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-ink-3">{DONOR_AGGREGATION_TEXT[ind.aggregation]}</p>
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-ink">Milestones</h3>
                {selectedProject.milestones.map((m) => (
                  <div key={m.title} className="flex items-center justify-between rounded-lg border border-line p-3 text-sm">
                    <div>
                      <p className="font-medium text-ink">{m.title}</p>
                      <p className="text-xs text-ink-3">
                        Due {m.targetDate} · {m.activitiesCompleted}/{m.activitiesTotal} activities
                      </p>
                    </div>
                    <Badge variant={m.done ? "success" : "secondary"}>{m.done ? "Done" : "In progress"}</Badge>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {activeReport ? (
        <Card className="border-brand/40">
          <CardHeader
            actions={
              <Button size="sm" variant="outline" onClick={() => setActiveReport(null)}>
                <X className="h-4 w-4" aria-hidden="true" /> Close
              </Button>
            }
          >
            <CardTitle>
              {activeReport.projectName} · Report v{activeReport.versionNo}
            </CardTitle>
            <CardDescription>
              {activeReport.periodStart} → {activeReport.periodEnd} · Issued {activeReport.issuedOn}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!thread ? (
              <p className="text-sm text-ink-3">Loading conversation…</p>
            ) : (
              <>
                <div className="space-y-2">
                  {thread.messages.length === 0 ? (
                    <p className="text-sm text-ink-3">No questions on this report yet.</p>
                  ) : (
                    thread.messages.map((m) => (
                      <div key={m.id} className="rounded-lg border border-line bg-surface-2/40 p-3 text-sm">
                        <p className="font-medium text-ink">{m.authorName}</p>
                        <p className="mt-1 text-ink-2">{m.body}</p>
                      </div>
                    ))
                  )}
                </div>
                <form onSubmit={sendQuestion} className="space-y-2">
                  <Textarea
                    rows={3}
                    required
                    placeholder="Ask the Nirmaan team a question about this report…"
                    value={messageBody}
                    onChange={(e) => setMessageBody(e.target.value)}
                  />
                  <div className="flex justify-end gap-2">
                    {!activeReport.acknowledgedAt ? (
                      <Button type="button" variant="outline" onClick={() => void acknowledge(activeReport.id)} disabled={sending}>
                        Acknowledge receipt
                      </Button>
                    ) : null}
                    <Button type="submit" disabled={sending}>
                      {sending ? "Sending…" : "Send message"}
                    </Button>
                  </div>
                </form>
              </>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
