import Link from "next/link";
import { redirect } from "next/navigation";
import { Check, Clock, Download, Minus, TriangleAlert } from "lucide-react";
import {
  REPORT_GRID_COLUMNS,
  ROLES,
  financialYearForDate,
  financialYearSchema,
  formatDate,
  hasRole,
  parseDateOnly,
  reportStatusGridQuerySchema,
  type ReportGridCell,
  type ReportStatusGrid,
} from "@nirman/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { PageHeader } from "@/components/ui/page-header";
import { handleAccessError } from "@/lib/access";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export const metadata = { title: "Reports status" };

const appearance = {
  SENT: { label: "Sent", Icon: Check, style: "bg-ok-soft text-ok-ink" },
  DUE: { label: "Due", Icon: Clock, style: "bg-warn-soft text-warn-ink" },
  OVERDUE: { label: "Overdue", Icon: TriangleAlert, style: "bg-bad-soft text-bad-ink" },
  NOT_APPLICABLE: { label: "Not applicable", Icon: Minus, style: "bg-surface-2 text-ink-3" },
} as const;

function GridStatus({ cell }: { cell: ReportGridCell }) {
  const { label, Icon, style } = appearance[cell.status];
  const date = cell.status === "SENT" ? cell.sentOn : "dueOn" in cell ? cell.dueOn : null;
  return (
    <div className={`rounded-md px-2 py-1.5 text-xs ${style}`}>
      <span className="flex items-center gap-1.5 whitespace-nowrap font-semibold">
        <Icon aria-hidden="true" className="size-3.5 shrink-0" />
        {label}
      </span>
      {date ? <time dateTime={date} className="ml-5 block whitespace-nowrap">{formatDate(date)}</time> : null}
    </div>
  );
}

function defaultFinancialYear(): string {
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: process.env.APP_TIME_ZONE || "Asia/Kolkata",
    year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  return financialYearForDate(parseDateOnly(date));
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user } = await requireServerSession();
  if (!hasRole(user, ROLES)) redirect("/forbidden");

  const params = await searchParams;
  const fy = financialYearSchema.safeParse(params.fy ?? defaultFinancialYear());
  const vertical = reportStatusGridQuerySchema.shape.vertical.safeParse(params.vertical || undefined);
  const manager = reportStatusGridQuerySchema.shape.partnershipManagerId.safeParse(params.partnershipManagerId || undefined);
  const query = new URLSearchParams({ fy: fy.success ? fy.data : defaultFinancialYear() });
  if (vertical.success && vertical.data) query.set("vertical", vertical.data);
  if (manager.success && manager.data) query.set("partnershipManagerId", manager.data);
  const grid = await apiGet<ReportStatusGrid>(`/api/reports/status-grid?${query}`).catch(handleAccessError);
  const selectedVertical = grid.verticals.find(({ id, name }) => id === vertical.data || name.toLowerCase() === vertical.data?.toLowerCase());
  const managerId = manager.data ?? "";
  const exportHref = `/api/reports/status-grid?${query}&format=xlsx`;

  return (
    <>
      <PageHeader
        title="Reports status"
        description="Track donor reports by project for the April to March financial year."
        actions={<a href={exportHref} className={buttonVariants({ variant: "outline" })}><Download aria-hidden="true" /> Export Excel</a>}
      />
      <form key={query.toString()} action="/reports" className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface p-4">
        <div className="w-full space-y-1.5 sm:w-36">
          <Label htmlFor="reports-fy">Financial year</Label>
          <Input id="reports-fy" name="fy" defaultValue={grid.fy} pattern="[0-9]{4}-[0-9]{2}" required aria-describedby="reports-fy-hint" />
          <span id="reports-fy-hint" className="sr-only">Use a year such as 2025-26.</span>
        </div>
        <div className="w-full space-y-1.5 sm:w-48">
          <Label htmlFor="reports-vertical">Vertical</Label>
          <NativeSelect id="reports-vertical" name="vertical" defaultValue={selectedVertical?.id ?? vertical.data ?? ""}>
            <option value="">All verticals</option>
            {vertical.data && !selectedVertical ? <option value={vertical.data}>{vertical.data}</option> : null}
            {grid.verticals.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </NativeSelect>
        </div>
        <div className="w-full space-y-1.5 sm:w-56">
          <Label htmlFor="reports-manager">Partnership manager</Label>
          <NativeSelect id="reports-manager" name="partnershipManagerId" defaultValue={managerId}>
            <option value="">All managers</option>
            {managerId && !grid.partnershipManagers.some(({ id }) => id === managerId)
              ? <option value={managerId}>Unavailable manager</option> : null}
            {grid.partnershipManagers.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </NativeSelect>
        </div>
        <Button type="submit">Apply filters</Button>
      </form>
      {!fy.success ? <p role="alert" className="text-sm text-bad-ink">Enter consecutive years in the format 2025-26. Showing {grid.fy}.</p> : null}
      {grid.rows.length ? (
        <div tabIndex={0} role="region" aria-label="Scrollable report status grid" className="isolate min-w-0 overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full border-separate border-spacing-0 text-left text-sm">
            <caption className="sr-only">Donor report status for FY {grid.fy}</caption>
            <thead className="bg-surface-2 text-ink">
              <tr>
                <th scope="col" className="sticky left-0 z-10 w-36 min-w-36 border-r border-line bg-surface-2 p-3 sm:w-60 sm:min-w-60">Project</th>
                {REPORT_GRID_COLUMNS.map((column) => <th key={column} scope="col" className="px-2 py-3">{column}</th>)}
              </tr>
            </thead>
            <tbody>
              {grid.rows.map((row) => (
                <tr key={row.projectId}>
                  <th scope="row" className="sticky left-0 z-10 border-r border-t border-line bg-surface p-3 align-top font-medium">
                    <Link href={`/projects/${row.projectId}/reports`} className="block wrap-anywhere text-brand-ink hover:underline">{row.projectName}</Link>
                    <span className="block text-xs text-ink-3">{row.code}{row.vertical ? ` · ${row.vertical.name}` : ""}</span>
                  </th>
                  {REPORT_GRID_COLUMNS.map((column) => (
                    <td key={column} className="min-w-32 border-t border-line px-2 py-2 align-top"><GridStatus cell={row.cells[column]} /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="rounded-xl border border-line bg-surface p-5 text-sm text-ink-3">No projects match these filters for FY {grid.fy}.</p>}
    </>
  );
}
