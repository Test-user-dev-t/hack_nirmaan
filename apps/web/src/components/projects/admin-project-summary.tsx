import Link from "next/link";
import { ChevronRight, Mail } from "lucide-react";
import { MILESTONE_STATUS_LABELS, PROJECT_ROLE_LABELS, formatDate, type ProjectDetail, type ProjectHealthRow, type ProjectMoney, type SubmissionListItem } from "@nirman/shared";
import { Meter } from "@/components/charts/figures";
import { HealthChip } from "@/components/dashboard/health-chip";
import { Avatar } from "@/components/ui/avatar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiGet } from "@/lib/api-server";
import { daysSince, relativeDays } from "@/lib/format";
import { cn } from "@/lib/utils";

type Level = "ok" | "warn" | "bad" | "none";
const STATUS_TEXT: Record<Level, string> = {
  ok: "text-ok-ink",
  warn: "text-warn-ink",
  bad: "text-bad-ink",
  none: "text-ink-3",
};
type ProjectMemberRole = ProjectDetail["members"][number]["role"];
const CONTACT_GROUPS: { label: string; roles: ProjectMemberRole[]; defaultOpen: boolean }[] = [
  { label: "Project leads", roles: ["PARTNERSHIP_MANAGER", "OPS_MANAGER"], defaultOpen: true },
  { label: "Field team", roles: ["FIELD"], defaultOpen: false },
  { label: "Other team members", roles: ["VIEWER"], defaultOpen: false },
];

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

interface Check {
  area: string;
  status: string;
  level: Level;
  fact: string;
  href: string;
}

/**
 * Admin's overview of one project, answering four questions in order: is delivery on pace, are
 * milestones on time, is reporting current, is money in order. Each answer is one row with a status
 * word, one fact, and a link to the tab behind it. Who to contact sits alongside. Read-only.
 */
export async function AdminProjectSummary({ project }: { project: ProjectDetail }) {
  const base = `/projects/${project.id}`;
  const id = encodeURIComponent(project.id);
  const [{ health: row, today }, money, submissions] = await Promise.all([
    apiGet<{ health: ProjectHealthRow; today: string }>(`/api/dashboard/projects/${id}/health`),
    apiGet<ProjectMoney>(`/api/projects/${id}/money`).catch(() => null),
    apiGet<{ submissions: SubmissionListItem[] }>(`/api/projects/${id}/submissions`)
      .then((r) => r.submissions)
      .catch(() => [] as SubmissionListItem[]),
  ]);

  const span = daysSince(project.startDate, project.endDate);
  const elapsed = span > 0 ? clamp((daysSince(project.startDate, today) / span) * 100) : 0;

  // Delivery: the weakest target decides, since an average can hide one KPI far behind.
  const measured = row.kpis.filter((k) => k.percentOfTarget !== null);
  const weakest = measured.length ? measured.reduce((low, k) => (k.percentOfTarget! < low.percentOfTarget! ? k : low)) : null;
  const weakestPct = weakest ? clamp(weakest.percentOfTarget!) : null;
  const delivery: Check = {
    area: "Delivery",
    href: "#targets",
    ...(weakest === null || weakestPct === null
      ? { status: "No targets", level: "none" as Level, fact: row.kpis.length ? "Targets have no figures yet" : "No targets set" }
      : weakestPct >= elapsed - 15
        ? { status: "On pace", level: "ok" as Level, fact: `Weakest: ${weakest.name}, ${weakestPct}% of target` }
        : weakestPct >= elapsed - 30
          ? { status: "Slipping", level: "warn" as Level, fact: `${weakest.name} at ${weakestPct}%, ${elapsed}% of time used` }
          : { status: "Behind plan", level: "bad" as Level, fact: `${weakest.name} at ${weakestPct}%, ${elapsed}% of time used` }),
  };

  // Milestones: overdue first, then what comes next.
  const overdue = project.milestones.filter((m) => m.status === "overdue");
  const next = project.milestones.find((m) => m.status !== "overdue");
  const milestones: Check = {
    area: "Milestones",
    href: "#milestones",
    ...(project.milestones.length === 0
      ? { status: "None planned", level: "none" as Level, fact: "No milestones yet" }
      : overdue.length > 0
        ? { status: "Overdue", level: "bad" as Level, fact: `${overdue.length} overdue, first: ${overdue[0]!.title}` }
        : { status: "On schedule", level: "ok" as Level, fact: next ? `Next: ${next.title}, ${formatDate(next.targetDate)}` : "All milestones done" }),
  };

  // Field reporting: how recent the last update is, and whether one is waiting for review.
  const waiting = submissions.filter((s) => s.state === "submitted");
  const oldestWaiting = waiting.reduce((max, s) => Math.max(max, daysSince(s.submittedAt, today)), 0);
  const lastUpdate = row.latestSubmissionAt ? daysSince(row.latestSubmissionAt, today) : null;
  const reporting: Check = {
    area: "Field reporting",
    href: `${base}?tab=progress`,
    ...(lastUpdate === null || lastUpdate > 30
      ? { status: "Stale", level: "bad" as Level, fact: lastUpdate === null ? "No update has been sent yet" : `Last update ${relativeDays(row.latestSubmissionAt!, today)}` }
      : waiting.length > 0 && oldestWaiting > 7
        ? { status: "Awaiting review", level: "warn" as Level, fact: `${waiting.length} waiting, oldest ${oldestWaiting} days` }
        : { status: "Up to date", level: "ok" as Level, fact: `Last update ${relativeDays(row.latestSubmissionAt!, today)}${waiting.length ? `, ${waiting.length} waiting` : ""}` }),
  };

  // Money: spending against cash received, and cash received against the grant.
  const received = money ? Number(money.received) : 0;
  const spent = money ? Number(money.spent) : 0;
  const allocated = money ? money.grants.reduce((sum, g) => sum + Number(g.allocated), 0) : 0;
  const receivedPct = allocated > 0 ? clamp((received / allocated) * 100) : 0;
  const funds: Check = {
    area: "Money",
    href: `${base}?tab=funds`,
    ...(!money
      ? { status: "Unavailable", level: "none" as Level, fact: "Funds could not be loaded" }
      : spent > received
        ? { status: "Overspent", level: "bad" as Level, fact: `Spent ${money.currency} ${money.spent} against ${money.currency} ${money.received} received` }
        : allocated === 0
          ? { status: "No grant", level: "none" as Level, fact: "No grant is linked to this project" }
          : receivedPct < elapsed - 25
            ? { status: "Receipts behind", level: "warn" as Level, fact: `${receivedPct}% of grant received, ${elapsed}% of time used` }
            : { status: "In order", level: "ok" as Level, fact: `${receivedPct}% of grant received, ${money.currency} ${money.balance} in hand` }),
  };

  const checks = [delivery, milestones, reporting, funds];
  const contactGroups = CONTACT_GROUPS.map((group) => ({
    ...group,
    people: project.members.filter((person) => group.roles.includes(person.role)),
  })).filter((group) => group.people.length > 0);

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="min-w-0 space-y-6 lg:col-span-2">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <HealthChip status={row.status} />
              <CardTitle className="text-[17px]">{row.reasons[0] ?? "Nothing is wrong"}</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <ul className="divide-y divide-line border-t border-line">
              {checks.map((check) => (
                <li key={check.area} className="flex items-start justify-between gap-4 px-5 py-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">{check.area}</p>
                    <p className="mt-0.5 text-sm text-ink-3">{check.fact}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-4">
                    <span className={cn("text-sm font-semibold", STATUS_TEXT[check.level])}>{check.status}</span>
                    <Link href={check.href} className="text-xs font-medium text-brand-ink hover:underline">
                      {check.href.startsWith("#") ? "See" : "Open"}
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card id="targets" className="scroll-mt-20">
          <CardHeader>
            <CardTitle className="text-[15px]">
              Targets <span className="font-normal text-ink-3">({row.kpis.length})</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {row.kpis.length === 0 ? (
              <p className="text-sm text-ink-3">No targets set.</p>
            ) : (
              <ul className="divide-y divide-line">
                {row.kpis.map((kpi) => {
                  const pct = kpi.percentOfTarget === null ? null : clamp(kpi.percentOfTarget);
                  const behind = pct !== null && pct < elapsed - 30;
                  return (
                    <li key={kpi.kpiId} className="py-2.5">
                      <div className="flex items-baseline justify-between gap-4 text-sm">
                        <span className="min-w-0 truncate text-ink">{kpi.name}</span>
                        <span className="figures shrink-0 text-xs text-ink-3">
                          {kpi.achieved} / {kpi.target ?? "—"} {kpi.unit}
                          <span className={cn("ml-2 font-semibold", behind ? "text-bad-ink" : "text-ink")}>{pct === null ? "—" : `${pct}%`}</span>
                        </span>
                      </div>
                      <Meter percent={pct ?? 0} size="sm" color={behind ? "var(--bad)" : "var(--brand)"} className="mt-1.5" />
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card id="milestones" className="scroll-mt-20">
          <CardHeader>
            <CardTitle className="text-[15px]">
              Milestones <span className="font-normal text-ink-3">({project.milestones.length})</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {project.milestones.length === 0 ? (
              <p className="text-sm text-ink-3">No milestones planned.</p>
            ) : (
              <ul className="divide-y divide-line">
                {project.milestones.map((m) => (
                  <li key={m.id} className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
                    <span className="min-w-0 truncate text-ink">{m.title}</span>
                    <span className={cn("shrink-0 text-xs", m.status === "overdue" ? "text-bad-ink" : "text-ink-3")}>
                      {formatDate(m.targetDate)} · {MILESTONE_STATUS_LABELS[m.status]}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="h-fit lg:sticky lg:top-6">
        <CardHeader>
          <div>
            <CardTitle className="text-[15px]">Project contacts</CardTitle>
            <CardDescription className="mt-1">
              {project.members.length} {project.members.length === 1 ? "person" : "people"} assigned
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {project.members.length === 0 ? (
            <p className="text-sm text-ink-3">No one is assigned yet.</p>
          ) : (
            <div className="divide-y divide-line">
              {contactGroups.map((group) => (
                <details
                  key={group.label}
                  open={group.defaultOpen || group.people.length <= 2}
                  className="group"
                >
                  <summary className="flex cursor-pointer list-none items-center gap-2 py-2 text-sm font-medium text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <ChevronRight className="h-4 w-4 shrink-0 text-ink-3 transition-transform group-open:rotate-90" aria-hidden="true" />
                    <span>{group.label}</span>
                    <span className="ml-auto text-xs font-normal tabular-nums text-ink-3">{group.people.length}</span>
                  </summary>
                  <ul className="divide-y divide-line pl-2">
                    {group.people.map((person) => (
                      <li key={person.id} className="flex min-w-0 items-start gap-2.5 py-2.5">
                        <Avatar name={person.name} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-ink">{person.name}</p>
                          <p className="mt-0.5 text-xs text-ink-3">{PROJECT_ROLE_LABELS[person.role]}</p>
                          <a
                            href={`mailto:${person.email}`}
                            aria-label={`Email ${person.name} at ${person.email}`}
                            className="mt-1 inline-flex min-w-0 items-start gap-1.5 text-xs text-brand-ink hover:underline"
                          >
                            <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span className="min-w-0 break-words">{person.email}</span>
                          </a>
                        </div>
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
