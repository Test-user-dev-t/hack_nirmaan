import { BadgeCheck, HandCoins, Sparkles, Target, TrendingUp } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { formatAmount, formatDate, type ReportData } from "@nirman/shared";
import { cn } from "@/lib/utils";

const NUMBER = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 });
const MAX_KPIS = 4;

function Chapter({ n, icon: Icon, title, children }: { n: number; icon: LucideIcon; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 print:break-inside-avoid">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="text-xs font-medium text-slate-400">{n}.</span>
        {title}
      </h3>
      <div className="mt-4 space-y-3 text-sm text-slate-700">{children}</div>
    </section>
  );
}

function money(currency: string, value: string): string {
  return `${currency} ${formatAmount(value)}`;
}

/**
 * The report as a story before the detailed tables: what was promised, what changed in the period,
 * what is verified, and how the money was used. Drawn from the same approved snapshot as the tables.
 */
export function ReportStory({ data }: { data: ReportData }) {
  const kpis = data.kpis.slice(0, MAX_KPIS);
  const changed = data.kpis.filter((k) => k.inPeriod !== null && Number(k.inPeriod) !== 0);
  const done = data.milestones.filter((m) => m.status === "done").length;
  const partners = [...new Set(data.funding.map((f) => f.partner))];
  const currency = data.funding[0]?.currency ?? data.money?.currency ?? "INR";
  const committed = data.funding.reduce((sum, f) => sum + Number(f.allocated), 0).toFixed(2);
  const latestNote = data.notes.at(-1);
  const m = data.money;
  const spentShare = m && Number(m.received) > 0 ? Math.min(100, Math.round((Number(m.spent) / Number(m.received)) * 100)) : null;
  const topCategories = (m?.byCategory ?? []).filter((c) => Number(c.inPeriod) > 0).sort((a, b) => Number(b.inPeriod) - Number(a.inPeriod)).slice(0, 4);
  const categoryMax = Math.max(1, ...topCategories.map((c) => Number(c.inPeriod)));

  return (
    <div className="space-y-5">
      <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-[#003c7a] via-[#2c5495] to-[#003366] p-6 text-white print:bg-none print:p-0 print:text-slate-900">
        <div className="pointer-events-none absolute -right-10 -top-16 h-52 w-52 rounded-full bg-nirmaan-yellow/20 blur-3xl print:hidden" aria-hidden="true" />
        <p className="relative text-[11px] font-semibold uppercase tracking-[0.2em] text-indigo-50 print:text-indigo-700">
          Report to {partners.join(" and ") || "our partners"}
        </p>
        <p className="relative mt-2 max-w-2xl text-lg font-semibold leading-snug sm:text-xl">
          From {formatDate(data.period.start)} to {formatDate(data.period.end)},{" "}
          {changed.length > 0
            ? changed
                .slice(0, 2)
                .map((k) => `${NUMBER.format(Number(k.inPeriod))} ${k.unit}`)
                .join(" and ") + " were recorded"
            : "work continued"}
          , with {done} of {data.milestones.length} milestones complete.
        </p>
        <p className="relative mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs text-indigo-50 ring-1 ring-white/15 print:bg-transparent print:px-0 print:text-slate-600 print:ring-0">
          <BadgeCheck className="h-3.5 w-3.5 text-indigo-50 print:text-indigo-700" aria-hidden="true" />
          Built only from {data.approvedSubmissions} approved {data.approvedSubmissions === 1 ? "update" : "updates"}, each checked by a reviewer
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Chapter n={1} icon={Target} title="What was promised">
          <p>
            {money(currency, committed)} committed by {partners.join(", ") || "partners"} for {formatDate(data.project.startDate)} to{" "}
            {formatDate(data.project.endDate)}.
          </p>
          <ul className="space-y-1.5">
            {kpis.filter((k) => k.target).map((k) => (
              <li key={k.name} className="flex justify-between gap-3">
                <span className="text-slate-600">{k.name}</span>
                <span className="font-semibold tabular-nums text-slate-900">
                  {NUMBER.format(Number(k.target))} {k.unit}
                </span>
              </li>
            ))}
            <li className="flex justify-between gap-3">
              <span className="text-slate-600">Milestones</span>
              <span className="font-semibold tabular-nums text-slate-900">{data.milestones.length}</span>
            </li>
          </ul>
        </Chapter>

        <Chapter n={2} icon={TrendingUp} title="What changed this period">
          {changed.length === 0 ? (
            <p className="text-slate-500">No new figures were approved in this period.</p>
          ) : (
            <ul className="space-y-2">
              {changed.slice(0, MAX_KPIS).map((k) => (
                <li key={k.name} className="flex items-baseline justify-between gap-3 rounded-lg bg-indigo-50/60 px-3 py-2">
                  <span className="text-slate-700">{k.name}</span>
                  <span className="font-semibold tabular-nums text-indigo-800">
                    {k.aggregation === "INCREMENTAL" ? "+" : ""}
                    {NUMBER.format(Number(k.inPeriod))} <span className="text-xs font-normal text-slate-500">{k.unit}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {latestNote ? (
            <blockquote className="border-l-4 border-indigo-300 pl-3 text-slate-600 italic">&ldquo;{latestNote.text}&rdquo;</blockquote>
          ) : null}
        </Chapter>

        <Chapter n={3} icon={BadgeCheck} title="What is verified so far">
          <ul className="space-y-3">
            {kpis.map((k) => {
              const pct = k.percentOfTarget;
              return (
                <li key={k.name}>
                  <div className="flex justify-between gap-3">
                    <span className="text-slate-600">{k.name}</span>
                    <span className="tabular-nums">
                      <span className="font-semibold text-slate-900">{NUMBER.format(Number(k.toDate))}</span>
                      {k.target ? <span className="text-slate-500"> of {NUMBER.format(Number(k.target))}</span> : null}
                      {pct !== null ? <span className="text-slate-500"> ({pct}%)</span> : null}
                    </span>
                  </div>
                  {pct !== null ? (
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                      <div className={cn("motion-bar h-full rounded-full", pct >= 100 ? "bg-indigo-500" : "bg-indigo-600")} style={{ width: `${Math.min(100, pct)}%` }} />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
          <p className="flex items-center gap-1.5 text-slate-600">
            <Sparkles className="h-4 w-4 text-indigo-900" aria-hidden="true" />
            {done} of {data.milestones.length} milestones completed, {data.photos.length} consented{" "}
            {data.photos.length === 1 ? "photo" : "photos"} as evidence.
          </p>
        </Chapter>

        <Chapter n={4} icon={HandCoins} title="How the money was used">
          {m ? (
            <>
              <dl className="grid grid-cols-3 gap-2">
                {[
                  ["Received", m.received],
                  ["Spent", m.spent],
                  ["Balance", m.balance],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-lg bg-slate-50 p-2.5">
                    <dt className="text-[11px] text-slate-500">{label}</dt>
                    <dd className="text-sm font-semibold tabular-nums text-slate-900">{money(m.currency, value!)}</dd>
                  </div>
                ))}
              </dl>
              {spentShare !== null ? <p className="text-slate-600">{spentShare}% of the money received has been spent so far.</p> : null}
              {topCategories.length > 0 ? (
                <ul className="space-y-1.5">
                  <li className="text-xs font-medium text-slate-500">Spent this period, by category</li>
                  {topCategories.map((c) => (
                    <li key={c.category} className="grid grid-cols-[7rem_1fr_auto] items-center gap-2 text-xs">
                      <span className="truncate text-slate-600">{c.category}</span>
                      <span className="h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                        <span className="motion-bar block h-full rounded-full bg-nirmaan-yellow" style={{ width: `${(Number(c.inPeriod) / categoryMax) * 100}%` }} />
                      </span>
                      <span className="tabular-nums text-slate-900">{money(m.currency, c.inPeriod)}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          ) : (
            <p className="text-slate-500">This report version has no money figures.</p>
          )}
        </Chapter>
      </div>

      <h3 className="pt-2 text-xs font-semibold uppercase tracking-wider text-slate-500">The detail</h3>
    </div>
  );
}
