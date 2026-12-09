"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  MapPin,
  ShieldAlert,
  Wallet,
} from "lucide-react";
import {
  CHECK_ESCALATION_DAYS,
  formatDate,
  submissionCheckSchema,
  type CheckQueueItem,
  type OpsOverview,
  type SubmissionDetail,
} from "@nirman/shared";
import { apiGet, apiPost } from "@/lib/api-client";
import { formatInr } from "@/lib/format";
import { ApiRequestError } from "@/lib/api-error";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { Label } from "@/components/ui/label";
import { StatCard } from "@/components/ui/stat-card";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { ViewSwitcher } from "@/components/ui/view-switcher";
import { toast } from "@/components/ui/toast";

type OpsTab = "checks" | "missing" | "attention" | "spending";

/** Task-first Operations Workspace powered by /api/ops/overview & /api/checks/queue. */
export function OpsWorkspace({
  overview,
  checks,
  userId,
  isEscalatedChecker,
}: {
  overview: OpsOverview;
  checks: CheckQueueItem[];
  userId: string;
  isEscalatedChecker: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<OpsTab>("checks");
  const [selected, setSelected] = useState<CheckQueueItem | null>(null);
  const [detail, setDetail] = useState<SubmissionDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [decision, setDecision] = useState<"PASSED" | "CHANGES_REQUESTED" | "">("");
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const missingSites = overview.projects.flatMap((p) =>
    p.sitesNotReported.map((s) => ({ ...s, projectId: p.projectId, projectCode: p.projectCode, projectName: p.projectName }))
  );
  const totalBlockers = overview.projects.reduce((s, p) => s + p.openBlockers, 0);
  const totalChangesReq = overview.projects.reduce((s, p) => s + p.changesRequested, 0);
  const escalatedCount = checks.filter((c) => c.escalated).length;

  async function openCheck(item: CheckQueueItem): Promise<void> {
    setSelected(item);
    setDecision("");
    setComment("");
    setError(null);
    setDetail(null);
    setLoadingDetail(true);
    try {
      const res = await apiGet<{ submission: SubmissionDetail }>(`/api/projects/${item.projectId}/submissions/${item.submissionId}`);
      setDetail(res.submission);
    } catch {
      setDetail(null);
    } finally {
      setLoadingDetail(false);
    }
  }

  async function submitCheck(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    if (!selected) return;
    if (!decision) {
      setError("Choose Pass first check or Ask for changes.");
      return;
    }
    const parsed = submissionCheckSchema.safeParse({ decision, comment: comment || undefined });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the form fields.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await apiPost(`/api/submissions/${selected.submissionId}/checks`, parsed.data);
      toast.success(decision === "PASSED" ? "First check passed — forwarded to Partnership review." : "Changes requested from the field coordinator.");
      setSelected(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not save check decision.");
    } finally {
      setSaving(false);
    }
  }

  void userId;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Awaiting first check" value={checks.length} icon={ClipboardCheck} tone={checks.length > 0 ? "amber" : "emerald"} hint={escalatedCount > 0 ? `${escalatedCount} past ${CHECK_ESCALATION_DAYS}d escalation` : undefined} />
        <StatCard label="Sites missing update" value={missingSites.length} icon={MapPin} tone={missingSites.length > 0 ? "amber" : "emerald"} />
        <StatCard label="Changes requested" value={totalChangesReq} icon={Clock} tone={totalChangesReq > 0 ? "red" : "slate"} />
        <StatCard label="Open blockers" value={totalBlockers} icon={AlertTriangle} tone={totalBlockers > 0 ? "red" : "emerald"} />
      </div>

      <ViewSwitcher<OpsTab>
        label="Operations focus"
        value={tab}
        onChange={setTab}
        options={[
          { value: "checks", label: "First checks", icon: ShieldAlert, count: checks.length },
          { value: "missing", label: "Missing site updates", icon: MapPin, count: missingSites.length },
          { value: "attention", label: "Blockers & corrections", icon: AlertTriangle, count: totalBlockers + totalChangesReq },
          { value: "spending", label: "Project spend", icon: Wallet, count: overview.projects.length },
        ]}
      />

      {tab === "checks" ? (
        <Card>
          <CardHeader>
            <CardTitle>
              {isEscalatedChecker ? `Escalated field checks (${CHECK_ESCALATION_DAYS}+ days waiting)` : "Field updates waiting for first check"}
            </CardTitle>
            <CardDescription>
              Checking a field update moves it to Partnership review, or sends it back to the coordinator for correction.
            </CardDescription>
          </CardHeader>
          {checks.length === 0 ? (
            <CardContent>
              <EmptyState
                icon={CheckCircle2}
                title="All caught up"
                description={isEscalatedChecker ? "No field updates have exceeded the 3-day operations window." : "There are no field updates waiting for your first check."}
              />
            </CardContent>
          ) : (
            <Table caption="Field updates waiting for first check">
              <THead>
                <tr>
                  <TH>Site &amp; Project</TH>
                  <TH>Period</TH>
                  <TH>Coordinator</TH>
                  <TH>Waiting</TH>
                  <TH className="text-right">Action</TH>
                </tr>
              </THead>
              <TBody>
                {checks.map((item) => (
                  <TR key={item.submissionId}>
                    <TD>
                      <span className="font-medium text-slate-900">{item.siteName ?? "Site update"}</span>
                      <span className="block font-mono text-xs text-slate-500">
                        {item.projectCode} · {item.projectName}
                      </span>
                    </TD>
                    <TD className="tabular-nums text-xs">
                      {formatDate(item.periodStart)} to {formatDate(item.periodEnd)}
                    </TD>
                    <TD>
                      {item.submittedByName}
                      {item.isCorrection ? (
                        <Badge variant="info" className="ml-2">Correction</Badge>
                      ) : null}
                    </TD>
                    <TD>
                      <Badge variant={item.escalated ? "danger" : "warning"}>
                        {item.waitingDays}d{item.escalated ? " · Escalated" : ""}
                      </Badge>
                    </TD>
                    <TD className="text-right">
                      <Button type="button" size="sm" onClick={() => void openCheck(item)}>
                        Inspect &amp; check
                      </Button>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </Card>
      ) : null}

      {tab === "missing" ? (
        <Card>
          <CardHeader>
            <CardTitle>Sites without a report for {formatDate(overview.month.start)} to {formatDate(overview.month.end)}</CardTitle>
            <CardDescription>Follow up with site coordinators or submit on their behalf from the project workspace.</CardDescription>
          </CardHeader>
          {missingSites.length === 0 ? (
            <CardContent>
              <EmptyState icon={CheckCircle2} title="Every active site reported" description="All assigned sites have an update for the latest reporting month." />
            </CardContent>
          ) : (
            <Table caption="Sites missing updates">
              <THead>
                <tr>
                  <TH>Site</TH>
                  <TH>Project</TH>
                  <TH className="text-right">Action</TH>
                </tr>
              </THead>
              <TBody>
                {missingSites.map((row) => (
                  <TR key={`${row.projectId}-${row.siteId}`}>
                    <TD className="font-medium text-slate-900">{row.name}</TD>
                    <TD>
                      <span className="font-mono text-xs text-slate-500">{row.projectCode}</span> · {row.projectName}
                    </TD>
                    <TD className="text-right">
                      <Link href={`/projects/${row.projectId}?tab=milestones`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                        Open delivery <ArrowRight aria-hidden="true" />
                      </Link>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </Card>
      ) : null}

      {tab === "attention" ? (
        <Card>
          <CardHeader>
            <CardTitle>Projects with blockers or unresolved corrections</CardTitle>
          </CardHeader>
          <Table caption="Projects with blockers or changes requested">
            <THead>
              <tr>
                <TH>Project</TH>
                <TH>Open blockers</TH>
                <TH>Changes requested</TH>
                <TH className="text-right">Workspace</TH>
              </tr>
            </THead>
            <TBody>
              {overview.projects.map((p) => (
                <TR key={p.projectId}>
                  <TD>
                    <span className="font-medium text-slate-900">{p.projectName}</span>
                    <span className="block font-mono text-xs text-slate-500">{p.projectCode}</span>
                  </TD>
                  <TD>
                    <Badge variant={p.openBlockers > 0 ? "danger" : "secondary"}>{p.openBlockers} open</Badge>
                  </TD>
                  <TD>
                    <Badge variant={p.changesRequested > 0 ? "warning" : "secondary"}>{p.changesRequested} awaiting fix</Badge>
                  </TD>
                  <TD className="text-right">
                    <Link href={`/projects/${p.projectId}?tab=progress`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                      View updates
                    </Link>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      ) : null}

      {tab === "spending" ? (
        <Card>
          <CardHeader>
            <CardTitle>Operational spending vs sanctioned allocation</CardTitle>
          </CardHeader>
          <Table caption="Spending summary across active projects">
            <THead>
              <tr>
                <TH>Project</TH>
                <TH className="text-right">Allocated</TH>
                <TH className="text-right">Spent</TH>
                <TH className="text-right">Funds tab</TH>
              </tr>
            </THead>
            <TBody>
              {overview.projects.map((p) => (
                <TR key={p.projectId}>
                  <TD>
                    <span className="font-medium text-slate-900">{p.projectName}</span>
                    <span className="block font-mono text-xs text-slate-500">{p.projectCode}</span>
                  </TD>
                  <TD className="text-right tabular-nums">{formatInr(p.allocated, p.currency)}</TD>
                  <TD className="text-right font-medium text-slate-900 tabular-nums">{formatInr(p.spent, p.currency)}</TD>
                  <TD className="text-right">
                    <Link href={`/projects/${p.projectId}?tab=funds`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                      Record spend
                    </Link>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      ) : null}

      <Drawer open={selected !== null} onOpenChange={(o) => !o && setSelected(null)}>
        {selected ? (
          <DrawerContent
            title={`First check · ${selected.siteName ?? selected.projectCode}`}
            description={`${selected.projectName} (${formatDate(selected.periodStart)} to ${formatDate(selected.periodEnd)})`}
          >
            {loadingDetail ? (
              <p className="text-sm text-slate-500">Loading submission figures...</p>
            ) : detail ? (
              <div className="space-y-5 text-sm">
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                  <p className="text-xs text-slate-500">Submitted by {detail.submittedByName}</p>
                  {detail.notes ? <p className="mt-1 text-slate-800">{detail.notes}</p> : <p className="mt-1 text-slate-500">No coordinator notes.</p>}
                </div>
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Submitted KPI figures</h3>
                  <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {detail.values.map((v, i) => (
                      <li key={i} className="flex items-center justify-between px-3 py-2">
                        <span className="text-slate-700">
                          {v.kpiName}
                          {v.siteName ? <span className="block text-xs text-slate-500">{v.siteName}</span> : null}
                        </span>
                        <span className="font-semibold tabular-nums text-slate-900">
                          {v.value} {v.unit}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <form onSubmit={submitCheck} className="space-y-4 border-t border-slate-200 pt-4">
                    <fieldset className="space-y-2">
                      <legend className="text-sm font-medium text-slate-900">Decision (not pre-selected)</legend>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 p-3 hover:bg-slate-50">
                          <input
                            type="radio"
                            name="check-decision"
                            checked={decision === "PASSED"}
                            onChange={() => setDecision("PASSED")}
                            className="accent-indigo-600"
                          />
                          <span className="font-medium text-emerald-800">Pass first check</span>
                        </label>
                        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 p-3 hover:bg-slate-50">
                          <input
                            type="radio"
                            name="check-decision"
                            checked={decision === "CHANGES_REQUESTED"}
                            onChange={() => setDecision("CHANGES_REQUESTED")}
                            className="accent-red-600"
                          />
                          <span className="font-medium text-red-800">Request changes</span>
                        </label>
                      </div>
                    </fieldset>
                    <div className="space-y-1.5">
                      <Label htmlFor="ops-check-comment">
                        Reviewer note {decision === "CHANGES_REQUESTED" ? "(required)" : "(optional)"}
                      </Label>
                      <Textarea
                        id="ops-check-comment"
                        rows={3}
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        placeholder="Explain what needs correction or confirm verification against attendance registers..."
                      />
                    </div>
                    {error ? (
                      <p role="alert" className="text-xs text-red-700">{error}</p>
                    ) : null}
                    <div className="flex justify-end gap-2">
                      <Button type="button" variant="outline" onClick={() => setSelected(null)}>Cancel</Button>
                      <Button type="submit" loading={saving}>Save check</Button>
                    </div>
                  </form>
              </div>
            ) : (
              <p className="text-sm text-red-700">Could not load submission details.</p>
            )}
          </DrawerContent>
        ) : null}
      </Drawer>
    </div>
  );
}
