import Link from "next/link";
import { CalendarClock, FileText, Wallet } from "lucide-react";
import { formatDate, type InstalmentRow } from "@nirman/shared";
import { DueReportAction, DueReportBadge, snapshotHref, type DueReport } from "@/components/reports/due-report-list";
import { FunderQuestions } from "./funder-questions";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Money } from "./money";

interface IssuedReport {
  id: string;
  projectId: string;
  projectName: string;
  periodStart: string;
  periodEnd: string;
  versionNo: number;
  issuedAt: string;
  waitingSince: string | null;
}

export interface FunderTimelineData {
  asOf: string;
  dues: DueReport[];
  instalments: (InstalmentRow & { grantTitle: string; currency: string })[];
  receipts: { id: string; instalmentId: string; receivedOn: string; amount: string }[];
  issued: IssuedReport[];
}

const periodLabel = (report: Pick<IssuedReport, "periodStart" | "periodEnd">) =>
  `${formatDate(report.periodStart)} to ${formatDate(report.periodEnd)}`;

export function FunderTimeline({ partnerId, data }: { partnerId: string; data: FunderTimelineData }) {
  const questions = data.issued.flatMap((report) => report.waitingSince ? [{ ...report, waitingSince: report.waitingSince }] : [])
    .sort((a, b) => a.waitingSince.localeCompare(b.waitingSince));
  const instalments = new Map(data.instalments.map((row) => [row.id, row]));
  const open = data.dues.filter((due) => due.group !== "closed");
  const schedule = [
    ...data.instalments.filter((row) => row.status !== "received").map((row) => ({
      id: row.id,
      date: row.dueOn,
      label: `${row.label} · ${row.grantTitle}`,
      badge: <Badge variant={row.status === "overdue" ? "danger" : "secondary"}>{row.status === "overdue" ? "Instalment overdue" : "Instalment due"}</Badge>,
      detail: <span><Money currency={row.currency} value={row.outstanding} /> outstanding</span>,
      action: <Link className={buttonVariants({ variant: "outline", size: "sm" })} href={`/grants/${row.grantId}#instalments`}>Open instalment schedule</Link>,
    })),
    ...open.map((due) => ({
      id: due.id, date: due.dueOn, label: `${due.kindLabel} · ${due.projectName}`,
      badge: <DueReportBadge due={due} />,
      detail: <span>{periodLabel(due)}{due.grantTitle ? ` · ${due.grantTitle}` : ""}{due.draft ? " · Ready to issue" : ""}</span>,
      action: <DueReportAction due={due} />,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  const history = [
    ...data.receipts.flatMap((receipt) => {
      const row = instalments.get(receipt.instalmentId);
      return row ? [{
        id: receipt.id, date: receipt.receivedOn, label: `${row.label} · ${row.grantTitle}`,
        badge: <Badge variant="success"><Wallet aria-hidden="true" /> Instalment payment received</Badge>,
        detail: <Money currency={row.currency} value={receipt.amount} />,
        action: <Link className={buttonVariants({ variant: "outline", size: "sm" })} href={`/grants/${row.grantId}#instalments`}>Open instalment schedule</Link>,
      }] : [];
    }),
    ...data.issued.map((report) => ({
      id: report.id, date: report.issuedAt, label: report.projectName,
      badge: <Badge variant="success"><FileText aria-hidden="true" /> Report issued</Badge>,
      detail: <span>{periodLabel(report)} · Version {report.versionNo}</span>,
      action: <Link className={buttonVariants({ variant: "outline", size: "sm" })} href={snapshotHref(report.projectId, report.id)}>Open issued report</Link>,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <section aria-labelledby="funder-timeline" className="space-y-4">
      <h2 id="funder-timeline" tabIndex={-1} className="scroll-mt-4 text-xl font-semibold text-slate-900">Funder timeline</h2>
      <FunderQuestions partnerId={partnerId} questions={questions} />
      {schedule.length === 0 && history.length === 0 ? (
        <EmptyState icon={CalendarClock} title="No activity yet" description="Open a grant below to schedule instalments or open a funded project to schedule reports." />
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <TimelineCard title="Deadlines and next steps" items={schedule} empty="No open deadlines." />
          <TimelineCard title="Received and issued" items={history} empty="Received instalments and issued reports appear here." />
        </div>
      )}
    </section>
  );
}

interface TimelineItem {
  id: string;
  date: string;
  label: string;
  badge: React.ReactNode;
  detail: React.ReactNode;
  action: React.ReactNode;
}

function TimelineCard({ title, items, empty }: { title: string; items: TimelineItem[]; empty: string }) {
  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
      <CardContent>
        {items.length === 0 ? <p className="text-sm text-slate-600">{empty}</p> : (
          <ol className="space-y-3 border-l border-slate-200 pl-4">
            {items.map((item) => (
              <li key={item.id} className="relative space-y-2 rounded-xl border border-slate-200 p-3 before:absolute before:-left-[1.35rem] before:top-5 before:h-2 before:w-2 before:rounded-full before:bg-indigo-600">
                <div className="flex flex-wrap items-center gap-2">
                  <time dateTime={item.date} className="text-xs font-medium tabular-nums text-slate-600">{formatDate(item.date)}</time>
                  {item.badge}
                </div>
                <p className="font-semibold text-slate-900">{item.label}</p>
                <p className="text-sm text-slate-600">{item.detail}</p>
                {item.action}
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
