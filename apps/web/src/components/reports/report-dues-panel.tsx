"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, CheckCircle2, Plus, XCircle } from "lucide-react";
import { formatDate, type ReportDueRow, type ReportDueStatus, type ReportKindRow } from "@nirman/shared";
import { apiGet, apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { Alert } from "@/components/ui/alert";
import { reportGeneratorHref, snapshotHref } from "./due-report-list";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { toast } from "@/components/ui/toast";

const DUE_BADGE: Record<ReportDueStatus, { label: string; variant: "default" | "warning" | "danger" | "success" | "secondary" }> = {
  upcoming: { label: "Upcoming", variant: "default" },
  due_soon: { label: "Due soon", variant: "warning" },
  overdue: { label: "Overdue", variant: "danger" },
  met: { label: "Issued", variant: "success" },
  cancelled: { label: "Cancelled", variant: "secondary" },
};

/** Funder reporting obligations for a project, backed by /api/projects/:id/reports/dues. */
export function ReportDuesPanel({
  projectId,
  grants,
  canManage,
}: {
  projectId: string;
  grants: { id: string; label: string }[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [dues, setDues] = useState<ReportDueRow[]>([]);
  const [kinds, setKinds] = useState<ReportKindRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const [kind, setKind] = useState("");
  const [grantId, setGrantId] = useState("");
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [dueOn, setDueOn] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setLoadError(null);
    try {
      const [dueRes, kindRes] = await Promise.all([
        apiGet<{ dues: ReportDueRow[] }>(`/api/projects/${projectId}/reports/dues`),
        canManage ? apiGet<{ kinds: ReportKindRow[] }>("/api/catalog/report-kinds") : Promise.resolve({ kinds: [] }),
      ]);
      setDues(dueRes.dues);
      setKinds(kindRes.kinds);
      setKind((prev) => prev || kindRes.kinds[0]?.key || "");
    } catch (err) {
      setLoadError(err instanceof ApiRequestError ? err.message : "Could not load reporting deadlines.");
    } finally {
      setLoading(false);
    }
  }, [projectId, canManage]);

  useEffect(() => {
    void load();
  }, [load]);

  async function addDue(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await apiPost(`/api/projects/${projectId}/reports/dues`, {
        kind,
        grantId: grantId || null,
        periodStart,
        periodEnd,
        dueOn,
      });
      toast.success("Reporting obligation scheduled.");
      setShowAdd(false);
      setPeriodStart("");
      setPeriodEnd("");
      setDueOn("");
      await load();
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not schedule obligation.");
    } finally {
      setSaving(false);
    }
  }

  async function confirmCancel(dueId: string): Promise<void> {
    if (!cancelReason.trim()) return;
    setSaving(true);
    try {
      await apiPost(`/api/projects/${projectId}/reports/dues/${dueId}/cancel`, {
        reason: cancelReason.trim(),
      });
      toast.success("Reporting obligation cancelled.");
      setCancellingId(null);
      setCancelReason("");
      await load();
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : "Could not cancel obligation.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <CardTitle>Donor reporting obligations</CardTitle>
          <CardDescription>
            Scheduled deadlines agreed with corporate or institutional funders. Met automatically once an issued report covers the period.
          </CardDescription>
        </div>
        {canManage ? (
          <Button type="button" size="sm" variant="outline" onClick={() => setShowAdd((v) => !v)}>
            <Plus aria-hidden="true" /> {showAdd ? "Close" : "Schedule due report"}
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4">
        {showAdd && canManage ? (
          <form onSubmit={addDue} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="space-y-1">
                <Label htmlFor="due-kind">Report type</Label>
                <NativeSelect id="due-kind" value={kind} onChange={(e) => setKind(e.target.value)} required>
                  <option value="">Choose type...</option>
                  {kinds.map((k) => (
                    <option key={k.id} value={k.key}>{k.label}</option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <Label htmlFor="due-grant">Grant (optional)</Label>
                <NativeSelect id="due-grant" value={grantId} onChange={(e) => setGrantId(e.target.value)}>
                  <option value="">All project funders</option>
                  {grants.map((g) => (
                    <option key={g.id} value={g.id}>{g.label}</option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <Label htmlFor="due-start">Period start</Label>
                <Input id="due-start" type="date" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="due-end">Period end</Label>
                <Input id="due-end" type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="due-date">Due to donor on</Label>
                <Input id="due-date" type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} required />
              </div>
            </div>
            {error ? <p role="alert" className="text-xs text-red-700">{error}</p> : null}
            <div className="flex justify-end">
              <Button type="submit" size="sm" loading={saving}>Save due date</Button>
            </div>
          </form>
        ) : null}

        {loading ? (
          <p role="status" className="text-sm text-slate-600">Loading report deadlines…</p>
        ) : loadError ? (
          <Alert variant="error" role="alert">
            <p>{loadError}</p><Button type="button" variant="outline" size="sm" onClick={() => void load()}>Try again</Button>
          </Alert>
        ) : dues.length === 0 ? (
          <p className="text-sm text-slate-500">No donor reporting deadlines scheduled yet.</p>
        ) : (
          <ul className="divide-y divide-slate-200">
            {dues.map((due) => {
              const badge = DUE_BADGE[due.status];
              return (
                <li key={due.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <CalendarClock className="h-4 w-4 text-slate-400" aria-hidden="true" />
                      <span className="font-medium text-slate-900">{due.kindLabel}</span>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </div>
                    <p className="text-xs text-slate-600 tabular-nums">
                      Period {formatDate(due.periodStart)} to {formatDate(due.periodEnd)} · Due {formatDate(due.dueOn)}
                      {due.daysUntilDue !== null && due.daysUntilDue < 0 ? ` (${Math.abs(due.daysUntilDue)} days overdue)` : ""}
                      {due.daysUntilDue !== null && due.daysUntilDue >= 0 ? ` (${due.daysUntilDue} days left)` : ""}
                    </p>
                    {due.metBy ? (
                      <p className="inline-flex items-center gap-1 text-xs text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Satisfied by report issued {formatDate(due.metBy.issuedAt)}
                      </p>
                    ) : null}
                    {due.cancelReason ? <p className="text-xs text-slate-500">Cancelled: {due.cancelReason}</p> : null}
                  </div>
                  <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                  {due.metBy ? (
                    <Link className={buttonVariants({ variant: "outline", size: "sm" })} href={snapshotHref(projectId, due.metBy.snapshotId)}>Open issued report</Link>
                  ) : canManage && !due.cancelledAt ? (
                    <Link className={buttonVariants({ variant: "outline", size: "sm" })} href={reportGeneratorHref(projectId, due.periodStart, due.periodEnd)}>Open generator</Link>
                  ) : null}
                  {canManage && !due.cancelledAt && due.status !== "met" ? (
                    cancellingId === due.id ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          value={cancelReason}
                          onChange={(e) => setCancelReason(e.target.value)}
                          placeholder="Reason for cancelling..."
                          aria-label="Reason for cancelling report due date"
                          className="w-full sm:w-56"
                        />
                        <Button type="button" size="sm" variant="destructive" loading={saving} onClick={() => void confirmCancel(due.id)}>
                          Confirm
                        </Button>
                        <Button type="button" size="sm" variant="ghost" onClick={() => setCancellingId(null)}>
                          Keep
                        </Button>
                      </div>
                    ) : (
                      <Button type="button" size="sm" variant="ghost" onClick={() => { setCancellingId(due.id); setCancelReason(""); }}>
                        <XCircle aria-hidden="true" /> Cancel
                      </Button>
                    )
                  ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
