import Link from "next/link";
import { ArrowUpRight, CalendarClock, Check, CircleHelp, CircleX, TriangleAlert } from "lucide-react";
import {
  RAG_DESCRIPTIONS,
  RAG_LABELS,
  RAG_STATUSES,
  formatDate,
  type PortfolioRagQuery,
  type PortfolioRagResponse,
  type RagAttentionStatus,
} from "@nirman/shared";
import { buttonVariants } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import styles from "./portfolio-rag.module.css";

const PATH = "/portfolio/health";
const STATUS_ICONS = { RED: CircleX, AMBER: TriangleAlert, GREEN: Check, COMPLETED: Check, UNKNOWN: CircleHelp };

function drillDownLink(filters: PortfolioRagQuery, vertical: string, rag: RagAttentionStatus): string {
  const query = new URLSearchParams({ vertical, rag });
  if (filters.donor) query.set("donor", filters.donor);
  if (filters.district) query.set("district", filters.district);
  return `${PATH}?${query}#rag-projects`;
}

function Filter({ name, label, options, value }: {
  name: keyof PortfolioRagQuery;
  label: string;
  options: { value: string; label: string }[];
  value?: string;
}) {
  // Keep a case-insensitive incoming filter selected when the API returned a display-cased option.
  const selected = options.find((option) => option.value.toLowerCase() === value?.toLowerCase()
    || option.label.toLowerCase() === value?.toLowerCase())?.value;
  const current = selected ?? value ?? "";
  return (
    <div className="min-w-0 space-y-1.5">
      <label className="block text-sm font-medium" htmlFor={`rag-${name}`}>{label}</label>
      <NativeSelect key={current} name={name} id={`rag-${name}`} defaultValue={current} className={styles.select}>
        <option value="">All {label === "Vertical" ? "verticals" : `${label.toLowerCase()}s`}</option>
        {value && !selected ? <option value={value}>{value}</option> : null}
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </NativeSelect>
    </div>
  );
}

export function PortfolioRag({ data, filters, rag }: {
  data: PortfolioRagResponse;
  filters: PortfolioRagQuery;
  rag: RagAttentionStatus | undefined;
}) {
  const projects = data.projects.filter((project) => rag ? project.status === rag : project.status === "RED" || project.status === "AMBER");
  const drillDownTitle = rag ? `${RAG_LABELS[rag]} projects` : "Projects that need attention";

  return (
    <div className={`${styles.portfolio} space-y-6 rounded-xl p-3 sm:p-5`}>
      <form action={PATH} method="get" className={`${styles.panel} grid gap-4 rounded-xl p-4 sm:grid-cols-2 xl:grid-cols-4 xl:items-end`}>
        <Filter name="vertical" label="Vertical" value={filters.vertical} options={data.filters.verticals.map((value) => ({ value, label: value }))} />
        <Filter name="donor" label="Donor" value={filters.donor} options={data.filters.donors.map(({ id, name }) => ({ value: id, label: name }))} />
        <Filter name="district" label="District" value={filters.district} options={data.filters.districts.map((value) => ({ value, label: value }))} />
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" className={buttonVariants({ className: styles.apply })}>Apply filters</button>
          <Link href={PATH} className={buttonVariants({ variant: "outline" })}>Clear</Link>
        </div>
      </form>

      <section aria-labelledby="rag-overview" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="rag-overview" className="text-lg font-semibold">Health by vertical</h2>
          <p className="flex items-center gap-1.5 text-sm">
            <CalendarClock size={16} aria-hidden="true" /> As of {formatDate(data.asOf)}
          </p>
        </div>
        {data.projects.length === 0 ? <p className="text-sm">No projects match these filters.</p> : null}
        <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {data.verticals.map(({ vertical, counts }) => (
            <article key={vertical} className={`${styles.panel} min-w-0 rounded-xl p-4`}>
              <h3 className="mb-3 break-words font-semibold">{vertical}</h3>
              <ul aria-label={`${vertical} project counts`} className={`${styles.counts} grid gap-2`}>
                {RAG_STATUSES.map((status) => {
                  const Icon = STATUS_ICONS[status];
                  const metric = (
                    <>
                      <span className="flex items-center gap-1.5 text-lg font-semibold tabular-nums">
                        <Icon size={16} aria-hidden="true" /> {counts[status]}
                      </span>
                      {" "}<span className="block text-xs font-medium">{RAG_LABELS[status]}</span>
                    </>
                  );
                  const className = `${styles.metric} ${styles[status.toLowerCase()]} block rounded-md px-2 py-1.5`;
                  return (
                    <li key={status} className="min-w-0">
                      {(status === "RED" || status === "AMBER") && counts[status] > 0 ? (
                        <Link
                          className={`${className} underline decoration-current underline-offset-2`}
                          href={drillDownLink(filters, vertical, status)}
                        >
                          {metric}
                          <span className="sr-only"> {counts[status] === 1 ? "project" : "projects"} in {vertical}</span>
                        </Link>
                      ) : <div className={className}>{metric}</div>}
                    </li>
                  );
                })}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <section id="rag-projects" tabIndex={-1} aria-labelledby="rag-projects-heading" className="scroll-mt-24 space-y-3">
        <h2 id="rag-projects-heading" className="text-lg font-semibold">{drillDownTitle}</h2>
        {projects.length === 0 ? <p className="text-sm">No projects need attention in this view.</p> : (
          <ul className="space-y-3">
            {projects.map((project) => (
              <li key={project.id} className={`${styles.panel} rounded-xl p-4`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="break-words font-semibold">
                      {project.canOpenProject ? (
                        <Link href={`/projects/${encodeURIComponent(project.id)}`} className="underline underline-offset-2">
                          {project.name} <ArrowUpRight size={15} className="inline" aria-hidden="true" />
                        </Link>
                      ) : project.name}
                    </h3>
                    <p className="break-words text-sm">{project.code} · {project.vertical}</p>
                  </div>
                  <span className={`${styles.metric} ${styles[project.status.toLowerCase()]} rounded-md px-2 py-1 text-xs font-semibold`}>
                    {RAG_LABELS[project.status]} · {RAG_DESCRIPTIONS[project.status]}
                  </span>
                </div>
                <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
                  {project.attention.map((item) => (
                    <li key={item.id} className="break-words">
                      <span className="font-medium">{item.title}{item.site ? ` (${item.site})` : null}</span>
                      {" — "}{item.reasons.join(" · ")}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
