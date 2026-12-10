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
import { TBody, TD, TH, THead, TR, Table, numeric } from "@/components/ui/table";
import { toast } from "@/components/ui/toast";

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

/** Grant disbursement tranche schedule backed by /api/grants/:grantId/instalments. */
export function GrantInstalmentsPanel({ grantId }: { grantId: string }) {
  const router = useRouter();
  const [data, setData] = useState<GrantInstalments | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);

  const [label, setLabel] = useState("");
  const [dueOn, setDueOn] = useState("");
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  const load = useCallback(async (): Promise<void> => {
    try {
      const res = await apiGet<GrantInstalments>(`/api/grants/${grantId}/instalments`);
      setData(res);
    } catch {
      // handled silently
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
      toast.success("Expected tranche added.");
      setLabel("");
      setDueOn("");
      setAmount("");
      setShowAdd(false);
      await load();
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not add tranche.");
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
      toast.success("Scheduled tranche cancelled.");
      setCancellingId(null);
      setCancelReason("");
      await load();
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : "Could not cancel tranche.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader
        actions={
          <Button type="button" size="sm" variant="outline" onClick={() => setShowAdd((v) => !v)}>
            <Plus aria-hidden="true" /> {showAdd ? "Close" : "Add tranche"}
          </Button>
        }
      >
        <CardTitle>Expected tranches & payment schedule</CardTitle>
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
              <Label htmlFor="inst-label">Tranche label</Label>
              <Input id="inst-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g., Tranche 2 — Midline milestone" required />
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
              <Button type="submit" size="sm" loading={saving}>Save tranche</Button>
            </div>
          </form>
        </CardContent>
      ) : null}

      {loading ? (
        <CardContent>
          <p className="text-sm text-slate-500">Loading disbursement schedule...</p>
        </CardContent>
      ) : !data || data.instalments.length === 0 ? (
        <CardContent>
          <p className="text-sm text-slate-500">
            No scheduled instalments yet. Add expected tranches above so overdue payments surface automatically.
          </p>
        </CardContent>
      ) : (
        <Table caption="Expected grant tranches">
          <THead>
            <tr>
              <TH>Tranche</TH>
              <TH>Due date</TH>
              <TH>Status</TH>
              <TH className={numeric}>Scheduled</TH>
              <TH className={numeric}>Received</TH>
              <TH className={numeric}>Outstanding</TH>
              <TH className="text-right">Action</TH>
            </tr>
          </THead>
          <TBody>
            {data.instalments.map((row) => {
              const badge = INSTALMENT_BADGE[row.status];
              return (
                <TR key={row.id}>
                  <TD className={row.cancelledAt ? "text-slate-400 line-through" : "font-medium text-slate-900"}>
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarClock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      {row.label}
                    </span>
                    {row.cancelReason ? <span className="block text-xs text-slate-500 no-underline">{row.cancelReason}</span> : null}
                  </TD>
                  <TD className="tabular-nums">
                    {formatDate(row.dueOn)}
                    {row.daysOverdue ? <span className="block text-xs text-red-700">{row.daysOverdue}d overdue</span> : null}
                  </TD>
                  <TD>
                    <Badge variant={badge.variant}>{badge.label}</Badge>
                  </TD>
                  <TD className={numeric}><Money currency={data.currency} value={row.amount} /></TD>
                  <TD className={numeric}><Money currency={data.currency} value={row.received} /></TD>
                  <TD className={numeric}><Money currency={data.currency} value={row.outstanding} /></TD>
                  <TD className="text-right">
                    {!row.cancelledAt && row.status !== "received" ? (
                      cancellingId === row.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <Input
                            value={cancelReason}
                            onChange={(e) => setCancelReason(e.target.value)}
                            placeholder="Reason..."
                            aria-label="Reason for cancelling tranche"
                            className="w-36"
                          />
                          <Button type="button" size="sm" variant="destructive" loading={saving} onClick={() => void cancelInstalment(row.id)}>
                            Confirm
                          </Button>
                          <Button type="button" size="sm" variant="ghost" onClick={() => setCancellingId(null)}>
                            Keep
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setCancellingId(row.id);
                            setCancelReason("");
                          }}
                        >
                          <XCircle aria-hidden="true" /> Cancel
                        </Button>
                      )
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
      )}
    </Card>
  );
}
