"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, CalendarClock, Clock, Search } from "lucide-react";
import { PARTNER_KIND_LABELS, formatDate, type FunderPortfolioRow, type PartnerListItem } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { formatCurrencyTotals, Money } from "./money";

type PartnerRow = FunderPortfolioRow & Pick<PartnerListItem, "contactEmail" | "contactName">;

function scheduleStatus(partner: FunderPortfolioRow) {
  if (partner.overdueReports || partner.overdueInstalments) return "overdue";
  if (partner.nextReport?.status === "due_soon") return "due_soon";
  if (partner.nextReport || partner.nextInstalment) return "scheduled";
  return "none";
}

const statusLabels = {
  overdue: "Overdue",
  due_soon: "Due soon",
  scheduled: "Scheduled",
  none: "No upcoming deadlines",
} as const;

function Status({ partner }: { partner: FunderPortfolioRow }) {
  const status = scheduleStatus(partner);
  const Icon = status === "overdue" ? AlertTriangle : status === "due_soon" ? Clock : CalendarClock;
  return <Badge variant={status === "overdue" ? "danger" : status === "due_soon" ? "warning" : "secondary"}><Icon aria-hidden="true" />{statusLabels[status]}</Badge>;
}

function PartnerName({ partner }: { partner: PartnerRow }) {
  return (
    <>
      <Link href={`/partners/${partner.partnerId}`} className="break-words font-semibold text-success hover:underline">{partner.name}</Link>
      <span className="mt-1 block text-xs text-muted-foreground">{[PARTNER_KIND_LABELS[partner.kind], partner.contactName].filter(Boolean).join(" · ")}</span>
    </>
  );
}

function NextReport({ partner }: { partner: FunderPortfolioRow }) {
  return partner.nextReport ? (
    <>
      <span className="block tabular-nums">{formatDate(partner.nextReport.dueOn)}</span>
      <span className="block text-xs text-muted-foreground">{partner.nextReport.kindLabel}</span>
    </>
  ) : <span className="text-muted-foreground">None scheduled</span>;
}

function committed(partner: PartnerRow) {
  return formatCurrencyTotals(partner.money.map(({ committed, currency }) => ({ currency, amount: committed })));
}

export function PartnerPortfolio({ partners }: { partners: PartnerRow[] }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [view, setView] = useState<"table" | "cards">("table");
  const visible = partners.filter((partner) =>
    (!status || scheduleStatus(partner) === status) &&
    [partner.name, partner.contactName, partner.contactEmail].some((text) => text?.toLowerCase().includes(query.trim().toLowerCase()))
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-4">
        <div className="min-w-0 flex-1 basis-48 space-y-1.5">
          <Label htmlFor="partner-search">Search partners</Label>
          <Input id="partner-search" type="search" placeholder="Name or contact" value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>
        <div className="min-w-0 basis-full space-y-1.5 sm:basis-48">
          <Label htmlFor="partner-deadline-filter">Deadline status</Label>
          <NativeSelect id="partner-deadline-filter" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </NativeSelect>
        </div>
        <div className="flex gap-1" role="group" aria-label="Partner layout">
          <Button type="button" variant={view === "table" ? "secondary" : "ghost"} aria-pressed={view === "table"} onClick={() => setView("table")}>Table</Button>
          <Button type="button" variant={view === "cards" ? "secondary" : "ghost"} aria-pressed={view === "cards"} onClick={() => setView("cards")}>Cards</Button>
        </div>
      </div>
      <p role="status" className="text-xs text-muted-foreground">{visible.length} of {partners.length} partners</p>
      {visible.length === 0 ? (
        <EmptyState icon={Search} title="No partners match" description="Try a different name or deadline status." />
      ) : view === "cards" ? (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((partner) => (
            <li key={partner.partnerId} className="min-w-0">
              <Card className="h-full border-border">
                <CardContent className="space-y-3 pt-5">
                  <div><PartnerName partner={partner} /></div>
                  <Status partner={partner} />
                  <dl className="grid gap-2 text-sm">
                    <div><dt className="text-muted-foreground">Grants and projects</dt><dd>{partner.grantCount} grants · {partner.projectCount} projects</dd></div>
                    <div><dt className="text-muted-foreground">Sanctioned</dt><dd className="font-medium tabular-nums">{committed(partner)}</dd></div>
                    <div><dt className="text-muted-foreground">Next report</dt><dd><NextReport partner={partner} /></dd></div>
                  </dl>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      ) : (
        <Card className="min-w-0">
          <Table caption="CSR partners and reporting deadlines">
            <THead><tr><TH>Corporate partner</TH><TH className="hidden lg:table-cell">Grants / projects</TH><TH>Sanctioned</TH><TH>Next report</TH><TH>Deadline status</TH></tr></THead>
            <TBody>
              {visible.map((partner) => (
                <TR key={partner.partnerId}>
                  <TD><PartnerName partner={partner} /></TD>
                  <TD className="hidden lg:table-cell">{partner.grantCount} grants · {partner.projectCount} projects</TD>
                  <TD className="tabular-nums">{committed(partner)}</TD>
                  <TD><NextReport partner={partner} /></TD>
                  <TD><Status partner={partner} /></TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}
    </div>
  );
}

export function PartnerDeadlines({ portfolio }: { portfolio: FunderPortfolioRow }) {
  return (
    <Card className="border-border">
      <CardContent className="space-y-3 pt-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">Partnership deadlines</h2>
          <Status partner={portfolio} />
        </div>
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <div><dt className="text-xs text-muted-foreground">Next report</dt><dd><NextReport partner={portfolio} /></dd></div>
          <div>
            <dt className="text-xs text-muted-foreground">Next instalment</dt>
            <dd>{portfolio.nextInstalment ? (
              <>
                <Link href={`/grants/${portfolio.nextInstalment.grantId}#instalments`} className="block font-medium text-success underline">{portfolio.nextInstalment.label}</Link>
                <span className="block">{formatDate(portfolio.nextInstalment.dueOn)} · <Money value={portfolio.nextInstalment.outstanding} currency={portfolio.nextInstalment.currency} /> outstanding</span>
              </>
            ) : "None scheduled"}</dd>
          </div>
          {portfolio.overdueReports || portfolio.overdueInstalments ? (
            <div><dt className="text-xs text-muted-foreground">Overdue</dt><dd>{portfolio.overdueReports} reports · {portfolio.overdueInstalments} instalments</dd></div>
          ) : null}
        </dl>
      </CardContent>
    </Card>
  );
}
