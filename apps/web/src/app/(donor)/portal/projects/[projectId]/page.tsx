import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, BadgeCheck, CalendarDays, MapPin } from "lucide-react";
import { DONOR_STANDING_LINE, formatDate, type DonorProjectDetail } from "@nirman/shared";
import { donorGet } from "@/components/donor/api";
import { EvidenceGallery } from "@/components/donor/evidence-gallery";
import { FinancialSummary } from "@/components/donor/financial-summary";
import { IndicatorsPanel } from "@/components/donor/indicators-panel";
import { DONOR_CARD, DONOR_LINK, DONOR_MUTED, DonorHeading, VerificationNote } from "@/components/donor/portal-ui";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "Project impact" };

export default async function DonorProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { project } = await donorGet<{ project: DonorProjectDetail }>(`/api/donor/projects/${encodeURIComponent(projectId)}`);
  const sectionLink = `inline-flex min-h-11 items-center rounded px-2 ${DONOR_LINK}`;

  return (
    <>
      <nav aria-label="Breadcrumb">
        <Link href="/portal" className={`inline-flex min-h-10 items-center gap-2 rounded text-sm font-medium ${DONOR_LINK}`}>
          <ArrowLeft className="size-4" aria-hidden="true" />
          Funded projects
        </Link>
      </nav>
      <Card className={`space-y-4 px-4 pt-5 sm:px-6 ${DONOR_CARD}`}>
        <DonorHeading title={project.name}>
          <ul className={`flex flex-wrap gap-x-4 gap-y-2 text-sm tabular-nums ${DONOR_MUTED}`}>
            {project.location ? (
              <li className="flex items-start gap-1.5">
                <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {project.location}
              </li>
            ) : null}
            <li className="flex items-start gap-1.5">
              <CalendarDays className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                <time dateTime={project.startDate}>{formatDate(project.startDate)}</time>
                {" – "}
                <time dateTime={project.endDate}>{formatDate(project.endDate)}</time>
              </span>
            </li>
            {project.lastVerifiedOn ? (
              <li className="flex items-start gap-1.5">
                <BadgeCheck className="mt-0.5 size-4 shrink-0 text-[#003c7a]" aria-hidden="true" />
                <span>Last verified <time dateTime={project.lastVerifiedOn}>{formatDate(project.lastVerifiedOn)}</time></span>
              </li>
            ) : null}
          </ul>
          {project.description ? <p className={`max-w-3xl break-words text-sm leading-relaxed ${DONOR_MUTED}`}>{project.description}</p> : null}
        </DonorHeading>
        <nav aria-label="Project sections" className="flex flex-wrap gap-x-2 border-t border-[#cad7e5] text-sm font-medium">
          <a href="#progress" className={sectionLink}>KPI progress</a>
          {project.money ? <a href="#financials" className={sectionLink}>Financial progress</a> : null}
          <a href="#evidence" className={sectionLink}>Evidence</a>
          <Link href="/portal/reports" className={sectionLink}>Issued reports</Link>
        </nav>
      </Card>
      <VerificationNote>{DONOR_STANDING_LINE}</VerificationNote>
      <div className={project.money ? "grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" : "grid gap-6"}>
        <IndicatorsPanel indicators={project.indicators} />
        {project.money ? <FinancialSummary money={project.money} /> : null}
      </div>
      <EvidenceGallery photos={project.photos} />
    </>
  );
}
