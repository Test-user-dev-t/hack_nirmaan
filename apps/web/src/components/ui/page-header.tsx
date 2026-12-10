import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";

export interface Crumb {
  label: string;
  href?: string;
}

/** Top of every page: breadcrumbs, title, short description and page actions. */
export function PageHeader({
  title,
  description,
  crumbs,
  actions,
  primaryAction,
  meta,
}: {
  title: ReactNode;
  description?: ReactNode;
  crumbs?: Crumb[];
  actions?: ReactNode;
  primaryAction?: ReactNode;
  /** Badges or facts shown beside the title. */
  meta?: ReactNode;
}) {
  return (
    <header className="space-y-3">
      {crumbs?.length ? (
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-1 text-sm text-slate-500">
            {crumbs.map((crumb, index) => (
              <li key={`${crumb.label}-${index}`} className="flex items-center gap-1">
                {index > 0 ? <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" /> : null}
                {crumb.href ? (
                  <Link href={crumb.href} className="rounded hover:text-slate-900 hover:underline">
                    {crumb.label}
                  </Link>
                ) : (
                  <span aria-current="page" className="text-slate-700">
                    {crumb.label}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      ) : null}
      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="break-words text-2xl font-semibold sm:text-3xl tracking-tight text-slate-900">{title}</h1>
            {meta}
          </div>
          {description ? <div className="max-w-3xl text-sm text-slate-500">{description}</div> : null}
        </div>
        {primaryAction || actions ? (
          <div className="flex flex-wrap items-center gap-2">
            {primaryAction}
            {actions}
          </div>
        ) : null}
      </div>
    </header>
  );
}
