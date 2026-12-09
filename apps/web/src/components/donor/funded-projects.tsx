import Link from "next/link";
import { ArrowUpRight, BadgeCheck, Banknote, ChartNoAxesColumn, FileText, FolderKanban, MapPin } from "lucide-react";
import { formatDate, type DonorOverview, type DonorProjectRow } from "@nirman/shared";
import { dashboardCard, dashboardLink, dashboardMuted, dashboardScope, DashboardEmpty, DashboardStatus, DetailsLink, MetricTile } from "@/components/charts/dashboard-ui";
import { KpiBullet, ProgressRing } from "@/components/charts/progress";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/utils";
import { formatDonorMoney, formatPercent, percentOfTarget } from "./presentation";

function ProjectCard({ project }: { project: DonorProjectRow }) {
  const lead = project.lead;
  const percent = lead ? percentOfTarget(lead) : null;

  return (
    <Card className={cn(dashboardCard, "relative h-full hover:bg-[var(--dashboard-track)]")}>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <h3 className="text-base">
              <Link href={`/donor/projects/${encodeURIComponent(project.id)}`} className={cn(dashboardLink, "after:absolute after:inset-0 after:rounded-xl")}>
                {project.name}
              </Link>
            </h3>
            {project.location ? (
              <p className={cn(dashboardMuted, "flex items-start gap-1.5 break-words text-xs")}>
                <MapPin className="size-3.5 shrink-0" aria-hidden="true" />{project.location}
              </p>
            ) : null}
          </div>
          <ArrowUpRight className="size-4 shrink-0" aria-hidden="true" />
        </div>
        {lead ? (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--dashboard-line)] bg-[var(--dashboard-card)] p-3">
            {percent !== null ? (
              <ProgressRing value={percent} center={formatPercent(percent)} label={`${lead.name}, ${formatPercent(percent)} of target verified`} />
            ) : null}
            <div className="min-w-0 flex-1 basis-36">
              <KpiBullet name={lead.name} achieved={lead.achieved} target={lead.target} planned={lead.planned}
                unit={lead.unit} verified={Boolean(lead.provenance.verifiedOn)} showStatus={false} />
            </div>
          </div>
        ) : <DashboardEmpty icon={ChartNoAxesColumn}>No indicators to display</DashboardEmpty>}
        {project.lastVerifiedOn ? (
          <DashboardStatus icon={BadgeCheck}>
            Verified <time dateTime={project.lastVerifiedOn}>{formatDate(project.lastVerifiedOn)}</time>
          </DashboardStatus>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function FundedProjects({ data }: { data: DonorOverview }) {
  return (
    <div className={cn(dashboardScope, "space-y-5 bg-[var(--dashboard-bg)] p-0.5")}>
      <PageHeader
        title={<span className="text-[var(--dashboard-ink)]">Funded projects</span>}
        description={<span className={cn(dashboardMuted, "break-words")}>{data.partners.map(({ name }) => name).join(" · ")}</span>}
        actions={<DetailsLink href="/donor/reports">View issued reports</DetailsLink>}
      />
      {data.grants.length ? (
        <section aria-label="Funding overview" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <MetricTile label="Funded projects" value={data.projectCount} icon={FolderKanban} />
          <MetricTile label="Grants" value={data.grantCount} icon={Banknote} />
          <MetricTile label="Latest verified update" value={data.lastVerifiedOn ? formatDate(data.lastVerifiedOn) : "Pending"} icon={BadgeCheck} />
        </section>
      ) : <DashboardEmpty icon={FolderKanban}>No grants to display</DashboardEmpty>}
      {data.grants.map((grant) => (
        <section key={grant.id} aria-labelledby={`grant-${grant.id}`} className="space-y-3">
          <header className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--dashboard-line)] pb-2">
            <div className="min-w-0">
              <h2 id={`grant-${grant.id}`} className="break-words text-lg font-semibold tracking-tight">{grant.title}</h2>
              <p className={cn(dashboardMuted, "text-xs tabular-nums")}>
                <time dateTime={grant.startDate}>{formatDate(grant.startDate)}</time>
                {grant.endDate ? <>{" – "}<time dateTime={grant.endDate}>{formatDate(grant.endDate)}</time></> : null}
              </p>
            </div>
            {grant.amountCommitted !== null ? (
              <DashboardStatus icon={FileText}>{formatDonorMoney(grant.amountCommitted, grant.currency)} committed</DashboardStatus>
            ) : null}
          </header>
          {grant.projects.length ? (
            <ul className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
              {grant.projects.map((project) => <li key={project.id} className="min-w-0"><ProjectCard project={project} /></li>)}
            </ul>
          ) : <DashboardEmpty icon={FolderKanban}>No projects linked to this grant</DashboardEmpty>}
        </section>
      ))}
    </div>
  );
}
