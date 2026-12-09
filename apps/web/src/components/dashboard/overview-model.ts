import type { FundOrigin, GrantMoney, ProjectHealthRow, ProjectListItem, SubmissionListItem } from "@nirman/shared";
import type { CalendarItem } from "@/lib/api-types/calendar";
import { dayOffset } from "@/components/charts/activity-data";

export interface DashboardProject {
  id: string;
  name: string;
  status: ProjectListItem["status"];
  partners: string[];
  program: string | null;
  health: ProjectHealthRow | null;
  milestoneCount: number;
  money: { currency: string; grants: Pick<GrantMoney, "allocated" | "received" | "fundOrigin">[]; spent: string } | null;
  submissions: Pick<SubmissionListItem, "state" | "submittedAt" | "supersededById">[];
}

function cents(amount: string): bigint {
  const [whole, fractional = ""] = amount.replace(/^-/, "").split(".");
  const absolute = BigInt(whole + fractional.padEnd(2, "0"));
  return amount.startsWith("-") ? -absolute : absolute;
}

function decimal(amount: bigint): string {
  const digits = (amount < 0n ? -amount : amount).toString().padStart(3, "0");
  return `${amount < 0n ? "-" : ""}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

export function portfolioFunds(projects: DashboardProject[]) {
  const totals = new Map<string, {
    utilised: bigint;
    origins: Map<FundOrigin, { committed: bigint; released: bigint }>;
  }>();
  for (const { money } of projects) {
    if (!money) continue;
    const group = totals.get(money.currency) ?? { utilised: 0n, origins: new Map<FundOrigin, { committed: bigint; released: bigint }>() };
    group.utilised += cents(money.spent);
    for (const grant of money.grants) {
      const origin = group.origins.get(grant.fundOrigin) ?? { committed: 0n, released: 0n };
      origin.committed += cents(grant.allocated);
      origin.released += cents(grant.received);
      group.origins.set(grant.fundOrigin, origin);
    }
    totals.set(money.currency, group);
  }
  return Array.from(totals, ([currency, group]) => ({
    currency,
    utilised: decimal(group.utilised),
    origins: Array.from(group.origins, ([origin, { committed, released }]) => ({
      origin, committed: decimal(committed), released: decimal(released),
    })),
  }));
}

export function upcomingDeadlines(items: CalendarItem[], today: string) {
  const closed = new Set(["done", "cancelled", "met", "received", "DONE", "COMPLETED"]);
  const end = dayOffset(today, 30);
  return items.filter((item) => item.date >= today && item.date <= end && !closed.has(item.status))
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}
