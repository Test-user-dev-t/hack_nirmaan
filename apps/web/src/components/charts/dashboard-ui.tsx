import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import styles from "./dashboard.module.css";
import { Sparkline, type SparkPoint } from "./recharts";

export const dashboardScope = cn(styles.scope, "min-w-0 rounded-xl text-[var(--dashboard-ink)]");
export const dashboardCard = "min-w-0 border-[var(--dashboard-line)] bg-[var(--dashboard-card)] text-[var(--dashboard-ink)] shadow-none";
export const dashboardMuted = "text-[var(--dashboard-muted)]";
export const dashboardLink = "break-words font-semibold text-[var(--dashboard-link)] underline-offset-4 hover:underline";
export const dashboardOutline = `${dashboardCard} hover:bg-[var(--dashboard-track)] hover:text-[var(--dashboard-ink)]`;
export const dashboardPrimary = "border border-[var(--dashboard-line)] bg-[var(--dashboard-primary)] text-[var(--dashboard-on-primary)] shadow-none hover:bg-[var(--dashboard-primary)] hover:underline";
export const dashboardDivide = "divide-y divide-[var(--dashboard-line)]";
export const chartTones = [1, 2, 3, 4, 5].map((index) => `var(--dashboard-chart-${index}, currentColor)`);

export function DashboardPanel({ title, action, children, id, className }: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  id?: string;
  className?: string;
}) {
  return (
    <Card id={id} className={cn(dashboardCard, "scroll-mt-6", className)}>
      <CardHeader actions={action}><CardTitle className="text-inherit">{title}</CardTitle></CardHeader>
      <CardContent className="px-4 sm:px-5">{children}</CardContent>
    </Card>
  );
}

export function DashboardEmpty({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <p className={cn(dashboardMuted, "flex items-center gap-2 rounded-lg border border-dashed border-[var(--dashboard-line)] px-3 py-3 text-sm")}>
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {children}
    </p>
  );
}

export function DashboardStatus({ icon: Icon, children, tone = 0 }: {
  icon: LucideIcon;
  children: ReactNode;
  tone?: number;
}) {
  return (
    <Badge
      className="max-w-full text-[var(--dashboard-ink)] ring-[var(--dashboard-line)]"
      style={{ backgroundColor: `color-mix(in srgb, ${chartTones[tone]} 10%, var(--dashboard-card))` }}
    >
      <Icon className="shrink-0" style={{ color: chartTones[tone] }} aria-hidden="true" />
      {children}
    </Badge>
  );
}

export function DetailsLink({ href, children = "View details" }: { href: string; children?: ReactNode }) {
  return (
    <Link href={href} className={cn(dashboardLink, "inline-flex min-h-8 items-center gap-1 text-sm")}>
      {children}
      <ArrowUpRight className="size-3.5 shrink-0" aria-hidden="true" />
    </Link>
  );
}

export function MetricTile({ label, value, icon: Icon, detail, href, series }: {
  label: string;
  value: ReactNode;
  icon: LucideIcon;
  detail?: ReactNode;
  href?: string;
  series?: { name: string; points: SparkPoint[] };
}) {
  return (
    <Card className={cn(dashboardCard, "relative flex flex-col gap-2 p-3.5 sm:p-4", href && "hover:bg-[var(--dashboard-track)]")}>
      <div className="flex min-h-9 items-start justify-between gap-2">
        <p className={cn(dashboardMuted, "min-w-0 break-words text-sm font-medium")}>
          {href ? <Link href={href} className="after:absolute after:inset-0 after:rounded-xl">{label}</Link> : label}
        </p>
        <Icon className="size-4 shrink-0" style={{ color: chartTones[0] }} aria-hidden="true" />
      </div>
      <p className="min-w-0 wrap-anywhere text-2xl leading-tight font-semibold tracking-tight tabular-nums sm:text-3xl">{value}</p>
      {series ? <Sparkline series={series.points} name={series.name} /> : null}
      {detail ? <p className={cn(dashboardMuted, "mt-auto text-xs tabular-nums")}>{detail}</p> : null}
    </Card>
  );
}
