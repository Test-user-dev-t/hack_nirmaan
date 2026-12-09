import { NavigationLink } from "@/components/feedback/navigation-link";
import { ArrowRight, BadgeCheck, FolderKanban, MapPin } from "lucide-react";
import { formatDate, DONOR_STANDING_LINE, type DonorOverview, type DonorProjectRow } from "@nirman/shared";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { IndicatorProgress } from "./indicator-progress";
import { DONOR_CARD, DONOR_LINK, DONOR_MUTED, DonorHeading, VerificationNote } from "./portal-ui";
import { formatDonorMoney } from "./presentation";

function ProjectCard({ project }: { project: DonorProjectRow }) {
  return (
    <Card className={`card-lift relative h-full focus-within:border-[#126967] hover:border-[#126967] ${DONOR_CARD}`}>
      <CardContent className="space-y-4 p-4">
        <div className="space-y-1">
          <h3 className="text-base font-semibold">
            <NavigationLink
              href={`/donor/projects/${encodeURIComponent(project.id)}`}
              className="flex items-start justify-between gap-2 rounded text-[#003629] after:absolute after:inset-0 after:rounded-xl after:content-['']"
            >
              <span className="min-w-0 break-words">{project.name}</span>
              <ArrowRight className="mt-0.5 size-4 shrink-0 text-[#126967]" aria-hidden="true" />
            </NavigationLink>
          </h3>
          {project.location ? (
            <p className={`flex items-start gap-1.5 text-xs ${DONOR_MUTED}`}>
              <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
              {project.location}
            </p>
          ) : null}
        </div>
        <div className="rounded-lg bg-[#f4f3ee] p-3">
          {project.lead ? <IndicatorProgress indicator={project.lead} compact /> : (
            <p className={`text-sm ${DONOR_MUTED}`}>No indicators to display</p>
          )}
        </div>
        {project.lastVerifiedOn ? (
          <p className={`flex items-start gap-1.5 text-xs ${DONOR_MUTED}`}>
            <BadgeCheck className="size-3.5 shrink-0 text-[#126967]" aria-hidden="true" />
            <span>Last verified <time dateTime={project.lastVerifiedOn}>{formatDate(project.lastVerifiedOn)}</time></span>
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function FundedProjects({ data }: { data: DonorOverview }) {
  return (
    <>
      <DonorHeading title="Funded projects">
        <p className={`break-words text-sm ${DONOR_MUTED}`}>
          {data.partners.map(({ name }) => name).join(" · ")}
        </p>
        <p className={`text-sm tabular-nums ${DONOR_MUTED}`}>
          {data.projectCount} {data.projectCount === 1 ? "project" : "projects"} across{" "}
          {data.grantCount} {data.grantCount === 1 ? "grant" : "grants"}
        </p>
      </DonorHeading>
      <VerificationNote>
        {DONOR_STANDING_LINE}{" "}
        <NavigationLink href="/donor/reports" className={`font-semibold ${DONOR_LINK}`}>View issued reports</NavigationLink>
      </VerificationNote>
      {data.grants.length === 0 ? (
        <EmptyState icon={FolderKanban} title="No grants to display" description="Funded projects will appear here when they’re linked to your organisation’s grants." />
      ) : data.grants.map((grant) => (
        <section key={grant.id} className="space-y-3">
          <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-[#d5d3c9] pb-3">
            <div className="min-w-0">
              <h2 className="break-words text-xl font-semibold tracking-tight">{grant.title}</h2>
              <p className={`mt-1 text-sm tabular-nums ${DONOR_MUTED}`}>
                <time dateTime={grant.startDate}>{formatDate(grant.startDate)}</time>
                {grant.endDate ? <>{" – "}<time dateTime={grant.endDate}>{formatDate(grant.endDate)}</time></> : null}
              </p>
            </div>
            {grant.amountCommitted !== null ? (
              <p className="max-w-full break-words rounded-lg bg-[#e6f4ee] px-3 py-2 text-sm font-medium text-[#003629] tabular-nums">
                {formatDonorMoney(grant.amountCommitted, grant.currency)} committed
              </p>
            ) : null}
          </header>
          {grant.projects.length === 0 ? (
            <EmptyState icon={FolderKanban} title="No projects linked to this grant yet" />
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
              {grant.projects.map((project) => <li key={project.id} className="min-w-0"><ProjectCard project={project} /></li>)}
            </ul>
          )}
        </section>
      ))}
    </>
  );
}
