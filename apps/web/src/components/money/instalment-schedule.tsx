"use client";

import { formatDate, type GrantInstalments, type InstalmentStatus } from "@nirman/shared";
import { CalendarClock, CheckCircle2, Clock, MinusCircle, TriangleAlert } from "lucide-react";
import { Money } from "@/components/partners/money";
import { ActionForm, Field } from "@/components/projects/form-parts";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { TBody, TD, TH, THead, TR, Table, numeric } from "@/components/ui/table";
import { apiPost } from "@/lib/api-client";
import { toFormState } from "@/lib/form-state";

const labels = {
  upcoming: { text: "Scheduled", icon: CalendarClock, variant: "info" },
  partly_received: { text: "Partly received", icon: Clock, variant: "warning" },
  received: { text: "Received", icon: CheckCircle2, variant: "success" },
  overdue: { text: "Overdue", icon: TriangleAlert, variant: "danger" },
  cancelled: { text: "Cancelled", icon: MinusCircle, variant: "secondary" },
} as const;

async function save(path: string, data: FormData, message: string) {
  try {
    await apiPost(path, Object.fromEntries(data));
    return { ok: true, message, fieldErrors: {} };
  } catch (error) {
    return toFormState(error);
  }
}

export function InstalmentBadge({ status }: { status: InstalmentStatus }) {
  const { icon: Icon, variant, text } = labels[status];
  return <Badge variant={variant}><Icon aria-hidden="true" />{text}</Badge>;
}

export function InstalmentSchedule({ schedule, canManage }: { schedule: GrantInstalments; canManage: boolean }) {
  const path = `/api/grants/${encodeURIComponent(schedule.grantId)}/instalments`;
  return (
    <Card id="instalments" className="scroll-mt-4 border-slate-200">
      <CardHeader>
        <CardTitle>Funding tranche schedule</CardTitle>
        <CardDescription>
          <Money currency={schedule.currency} value={schedule.scheduled} /> scheduled out of <Money currency={schedule.currency} value={schedule.totalAmount} /> sanctioned.
        </CardDescription>
      </CardHeader>
      {schedule.instalments.length > 0 ? (
        <Table caption="Grant instalments">
          <THead><tr><TH>Tranche</TH><TH className={numeric}>Scheduled / received</TH><TH>Status</TH></tr></THead>
          <TBody>
            {schedule.instalments.map((row) => (
              <TR key={row.id}>
                <TD>
                  <span className="block font-medium">{row.label}</span>
                  <time dateTime={row.dueOn} className="block text-xs tabular-nums text-slate-600">{formatDate(row.dueOn)}</time>
                </TD>
                <TD className={numeric}>
                  <span className="block"><Money currency={schedule.currency} value={row.amount} /></span>
                  <span className="block text-xs text-slate-600"><Money currency={schedule.currency} value={row.received} /> received</span>
                </TD>
                <TD>
                  <InstalmentBadge status={row.status} />
                  {row.cancelReason ? <p className="mt-1 max-w-48 break-words text-xs">{row.cancelReason}</p> : null}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      ) : <CardContent><p className="text-sm text-slate-600">No instalments scheduled.</p></CardContent>}
      {canManage && <CardContent className="space-y-3 border-t border-slate-200 pt-4">
        <details className="rounded-lg border border-slate-200 p-3">
          <summary className="cursor-pointer text-sm font-semibold text-indigo-900">Schedule an instalment</summary>
          <div className="pt-4">
            <ActionForm action={(_state, data) => save(path, data, "Instalment scheduled.")} submitLabel="Schedule instalment" footer="inline">
              {(state) => (
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field idPrefix="instalment" name="label" label="Tranche name" state={state}>
                    {(props) => <Input {...props} required maxLength={200} placeholder="Tranche 1 — Mobilisation" />}
                  </Field>
                  <Field idPrefix="instalment" name="dueOn" label="Due date" state={state}>
                    {(props) => <Input {...props} type="date" required />}
                  </Field>
                  <Field idPrefix="instalment" name="amount" label={`Amount (${schedule.currency})`} state={state}>
                    {(props) => <Input {...props} inputMode="decimal" required />}
                  </Field>
                </div>
              )}
            </ActionForm>
          </div>
        </details>
        {schedule.instalments.filter((row) => !row.cancelledAt && Number(row.received) === 0).map((row) => (
          <details key={row.id} className="rounded-lg border border-slate-200 p-3">
            <summary className="cursor-pointer break-words text-sm font-medium">Cancel {row.label}</summary>
            <div className="pt-4">
              <ActionForm action={(_state, data) => save(`${path}/${encodeURIComponent(row.id)}/cancel`, data, "Instalment cancelled.")} submitLabel="Cancel instalment" footer="inline">
                {(state) => (
                  <Field idPrefix={`cancel-${row.id}`} name="reason" label="Reason for cancellation" state={state}>
                    {(props) => <Input {...props} required maxLength={500} />}
                  </Field>
                )}
              </ActionForm>
            </div>
          </details>
        ))}
      </CardContent>}
    </Card>
  );
}
