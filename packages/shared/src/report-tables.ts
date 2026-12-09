import { formatDate } from "./dates";
import { KPI_TYPE_LABELS } from "./labels";
import { MILESTONE_REPORT_STATUS_LABELS, type ReportData } from "./reports";

/** A cell is text, or a number kept as an exact decimal string. */
export type ReportCell = string | { number: string; format: "number" | "money" | "percent" };

export interface ReportTable {
  key: "funding" | "money" | "spending" | "milestones" | "kpis" | "notes";
  title: string;
  columns: string[];
  /** Relative column widths, for the PDF. */
  widths: number[];
  rows: ReportCell[][];
  empty: string;
}

/** Group digits Indian style (12,34,567.50) without going through floating point. */
export function formatAmount(value: string): string {
  const negative = value.startsWith("-");
  const [whole = "0", fraction] = value.replace("-", "").split(".");
  const last3 = whole.slice(-3);
  const rest = whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  const grouped = rest ? `${rest},${last3}` : last3;
  return `${negative ? "-" : ""}${grouped}${fraction ? `.${fraction}` : ""}`;
}

export function cellText(cell: ReportCell): string {
  if (typeof cell === "string") return cell;
  if (cell.format === "percent") return `${cell.number}%`;
  return formatAmount(cell.number);
}

const num = (value: string): ReportCell => ({ number: value, format: "number" });
const amount = (value: string): ReportCell => ({ number: value, format: "money" });

/** The report's tables. Screen, PDF and Excel all use these, so their numbers always match. */
function moneyTables(data: ReportData): ReportTable[] {
  const money = data.money;
  if (!money) return [];
  const end = formatDate(data.period.end);
  return [
    {
      key: "money",
      title: `Funds received and spent (to ${end}, ${money.currency})`,
      columns: ["Grant", "Allocated", "Received", "Not yet received"],
      widths: [4, 2, 2, 2],
      rows: [
        ...money.grants.map((row): ReportCell[] => [
          `${row.partnerName}: ${row.title}`,
          amount(row.allocated),
          amount(row.received),
          amount(row.notYetReceived),
        ]),
        ["Total received", "", amount(money.received), ""],
        ["Total spent", "", amount(money.spent), ""],
        ["Balance (received minus spent)", "", amount(money.balance), ""],
      ],
      empty: "No funds recorded.",
    },
    {
      key: "spending",
      title: `Spending by category (${money.currency})`,
      columns: ["Category", "This period", "To date"],
      widths: [4, 2, 2],
      rows: [
        ...money.byCategory.map((row): ReportCell[] => [row.category, amount(row.inPeriod), amount(row.toDate)]),
        ["Total", amount(money.spentInPeriod), amount(money.spent)],
      ],
      empty: "No spending recorded.",
    },
  ];
}

/** `hideMoney` is for funder contacts who may not see money figures: no amounts anywhere. */
export interface ReportTableOptions {
  hideMoney?: boolean;
}

function fundingTable(data: ReportData, hideMoney: boolean): ReportTable {
  if (hideMoney) {
    return {
      key: "funding",
      title: "Grant",
      columns: ["Partner", "Grant"],
      widths: [4, 5],
      rows: data.funding.map((row) => [row.partner, row.grant]),
      empty: "No grant is linked to this project.",
    };
  }
  return {
    key: "funding",
    title: "Grant and funding",
    columns: ["Partner", "Grant", "Currency", "Grant amount", "Allocated to this project"],
    widths: [3, 3, 1.4, 2, 2.2],
    rows: data.funding.map((row) => [row.partner, row.grant, row.currency, amount(row.grantTotal), amount(row.allocated)]),
    empty: "No grant is linked to this project.",
  };
}

export function reportTables(data: ReportData, options: ReportTableOptions = {}): ReportTable[] {
  const hideMoney = options.hideMoney ?? false;
  return [
    fundingTable(data, hideMoney),
    ...(hideMoney ? [] : moneyTables(data)),
    {
      key: "milestones",
      title: `Milestones (status on ${formatDate(data.period.end)})`,
      columns: ["Milestone", "Due", "Status", "Activities completed"],
      widths: [4, 1.6, 1.6, 1.8],
      rows: data.milestones.map((row) => [
        row.title,
        formatDate(row.targetDate),
        MILESTONE_REPORT_STATUS_LABELS[row.status],
        `${row.activitiesCompleted} of ${row.activitiesTotal}`,
      ]),
      empty: "No milestones.",
    },
    {
      key: "kpis",
      title: "KPIs: achieved against target (approved data only)",
      columns: ["KPI", "Type", "How it adds up", "This period", "To date", "Target", "% of target"],
      widths: [3, 1.2, 2.6, 1.3, 1.3, 1.3, 1.2],
      rows: data.kpis.map((row) => [
        `${row.name} (${row.unit})`,
        KPI_TYPE_LABELS[row.type],
        row.rule,
        row.inPeriod === null ? "Not reported" : num(row.inPeriod),
        num(row.toDate),
        row.target === null ? "Not set" : num(row.target),
        row.percentOfTarget === null ? "-" : { number: String(row.percentOfTarget), format: "percent" },
      ]),
      empty: "No KPIs.",
    },
    {
      key: "notes",
      title: "Notes from the field",
      columns: ["Period", "Note"],
      widths: [2, 7],
      rows: data.notes.map((row) => [`${formatDate(row.periodStart)} to ${formatDate(row.periodEnd)}`, row.text]),
      empty: "No notes in this period.",
    },
  ];
}
