"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, Download, Plus, XCircle } from "lucide-react";
import {
  formatDate,
  type GrantInstalments,
  type InstalmentStatus,
} from "@nirman/shared";
import { apiGet, apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { Money } from "@/components/partners/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";
import { toast } from "@/components/ui/toast";
import { InstalmentReceipt } from "./instalment-receipt";

const INSTALMENT_BADGE: Record<InstalmentStatus, { label: string; variant: "default" | "info" | "success" | "danger" | "secondary" }> = {
  upcoming: { label: "Upcoming", variant: "default" },
  partly_received: { label: "Partly received", variant: "info" },
  received: { label: "Received", variant: "success" },
  overdue: { label: "Overdue", variant: "danger" },
  cancelled: { label: "Cancelled", variant: "secondary" },
};

export function UtilisationCertificatePanel({
  grantId, financialYears, defaultYear,
}: {
  grantId: string;
  financialYears: string[];
  defaultYear: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Utilisation certificate</CardTitle>
        <CardDescription>Download received funds, approved spending and balance for April to March.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={`/api/grants/${encodeURIComponent(grantId)}/utilisation-certificate`} method="get"
          className="flex flex-wrap items-end gap-3">
          <div className="w-full space-y-1 sm:w-auto">
            <Label htmlFor="certificate-fy">Financial year</Label>
            <select id="certificate-fy" name="fy" defaultValue={defaultYear} required
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
              {financialYears.map((fy) => <option key={fy} value={fy}>{fy}</option>)}
            </select>
          </div>
          <Button type="submit" name="format" value="pdf">
            <Download aria-hidden="true" /> Download PDF
          </Button>
          <Button type="submit" name="format" value="xlsx" variant="outline">
            <Download aria-hidden="true" /> Download Excel
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

/** Grant disbursement instalment schedule backed by /api/grants/:grantId/instalments. */
export function GrantInstalmentsPanel({ grantId, projects }: {
  grantId: string;
  projects: { id: string; label: string }[];
}) {
  const router = useRouter();
  const [data, setData] = useState<GrantInstalments | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const [label, setLabel] = useState("");
  const [dueOn, setDueOn] = useState("");
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiGet<GrantInstalments>(`/api/grants/${grantId}/instalments`);
      setData(res);
    } catch (err) {
      setLoadError(err instanceof ApiRequestError ? err.message : "Could not load the schedule.");
    } finally {
      setLoading(false);
    }
  }, [grantId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function addInstalment(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await apiPost(`/api/grants/${grantId}/instalments`, {
        label,
        dueOn,
        amount,
      });
      toast.success("Expected instalment added.");
      setLabel("");
      setDueOn("");
      setAmount("");
      setShowAdd(false);
      await load();
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not add instalment.");
    } finally {
      setSaving(false);
    }
  }

  async function cancelInstalment(instalmentId: string): Promise<void> {
    if (!cancelReason.trim()) return;
    setSaving(true);
    try {
      await apiPost(`/api/grants/${grantId}/instalments/${instalmentId}/cancel`, {
        reason: cancelReason.trim(),
      });
      toast.success("Scheduled instalment cancelled.");
      setCancellingId(null);
      setCancelReason("");
      await load();
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : "Could not cancel instalment.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader
        actions={
          <Button type="button" size="sm" variant="outline" onClick={() => setShowAdd((v) => !v)}>
            <Plus aria-hidden="true" /> {showAdd ? "Close" : "Add instalment"}
          </Button>
        }
      >
        <CardTitle>Instalment schedule</CardTitle>
        <CardDescription>
          {data
            ? `Scheduled: ${data.currency} ${data.scheduled} · Unscheduled balance: ${data.currency} ${data.unscheduled}.`
            : "Scheduled donor disbursements for this grant."}
        </CardDescription>
      </CardHeader>

      {showAdd ? (
        <CardContent className="border-b border-slate-200 bg-slate-50/70">
          <form onSubmit={addInstalment} className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="inst-label">Instalment label</Label>
              <Input id="inst-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g., Instalment 2 — Midline milestone" required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="inst-due">Expected on</Label>
              <Input id="inst-due" type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="inst-amt">Amount</Label>
              <Input id="inst-amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="1500000" required />
            </div>
            {error ? <p role="alert" className="text-xs text-red-700 sm:col-span-4">{error}</p> : null}
            <div className="flex justify-end sm:col-span-4">
              <Button type="submit" size="sm" loading={saving}>Save instalment</Button>
            </div>
          </form>
        </CardContent>
      ) : null}

      {loading ? (
        <CardContent>
          <p role="status" className="text-sm text-slate-600">Loading instalment schedule…</p>
        </CardContent>
      ) : loadError ? (
        <CardContent><Alert variant="error" role="alert">
          <p>{loadError}</p><Button type="button" size="sm" variant="outline" onClick={() => void load()}>Try again</Button>
        </Alert></CardContent>
      ) : !data || data.instalments.length === 0 ? (
        <CardContent>
          <p className="text-sm text-slate-500">
            No scheduled instalments yet. Add expected instalments above so overdue payments surface automatically.
          </p>
        </CardContent>
      ) : (
        <CardContent>
          <ul className="grid gap-3 xl:grid-cols-2">
            {data.instalments.map((row) => {
              const badge = INSTALMENT_BADGE[row.status];
              return (
                <li key={row.id} className="min-w-0 space-y-3 rounded-xl border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-slate-900">{row.label}</p>
                    <Badge variant={badge.variant}>{badge.label}</Badge>
                  </div>
                  <p className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
                    <CalendarClock className="h-4 w-4" aria-hidden="true" /> Due {formatDate(row.dueOn)}
                    {row.daysOverdue ? <span className="text-red-700">· {row.daysOverdue} days overdue</span> : null}
                  </p>
                  <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
                    <div><dt className="text-slate-600">Scheduled</dt><dd><Money currency={data.currency} value={row.amount} /></dd></div>
                    <div><dt className="text-slate-600">Received</dt><dd><Money currency={data.currency} value={row.received} /></dd></div>
                    <div><dt className="text-slate-600">Outstanding</dt><dd><Money currency={data.currency} value={row.outstanding} /></dd></div>
                  </dl>
                  {row.cancelReason ? <p className="text-sm text-slate-600">{row.cancelReason}</p> : null}
                  <div className="flex flex-wrap gap-2">
                  {!row.cancelledAt && row.status !== "received" && projects.length > 0 ? (
                    <InstalmentReceipt row={row} projects={projects} currency={data.currency} onRecorded={load} />
                  ) : null}
                  {!row.cancelledAt && row.status !== "received" && projects.length === 0 ? (
                    <p className="text-sm text-slate-600">Link a project you manage to record its payment.</p>
                  ) : null}
                  {!row.cancelledAt && row.status !== "received" ? (
                    cancellingId === row.id ? (
                      <div className="flex flex-wrap items-end gap-2">
                        <div className="w-full space-y-1 sm:w-auto">
                          <Label htmlFor={`cancel-${row.id}`}>Reason for cancelling instalment</Label>
                          <Input id={`cancel-${row.id}`} value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
                        </div>
                        <Button type="button" size="sm" variant="destructive" loading={saving} disabled={!cancelReason.trim()}
                          onClick={() => void cancelInstalment(row.id)}>Confirm cancellation</Button>
                        <Button type="button" size="sm" variant="ghost" onClick={() => setCancellingId(null)}>Keep</Button>
                      </div>
                    ) : (
                      <Button type="button" size="sm" variant="ghost" onClick={() => { setCancellingId(row.id); setCancelReason(""); }}>
                        <XCircle aria-hidden="true" /> Cancel instalment <span className="sr-only">{row.label}</span>
                      </Button>
                    )
                  ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </CardContent>
      )}
    </Card>
  );
}
