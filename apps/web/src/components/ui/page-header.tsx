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
  meta,
  eyebrow,
}: {
  title: ReactNode;
  description?: ReactNode;
  crumbs?: Crumb[];
  actions?: ReactNode;
  /** Badges or facts shown beside the title. */
  meta?: ReactNode;
  /** A small line above the title, such as today's date. */
  eyebrow?: ReactNode;
}) {
  return (
    <header className="space-y-3">
      {crumbs?.length ? (
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-1 text-sm text-ink-3">
            {crumbs.map((crumb, index) => (
              <li key={`${crumb.label}-${index}`} className="flex min-w-0 items-center gap-1">
                {index > 0 ? <ChevronRight className="h-3.5 w-3.5 shrink-0 text-ink-3/70" aria-hidden="true" /> : null}
                {crumb.href ? (
                  <Link href={crumb.href} className="truncate rounded hover:text-ink">
                    {crumb.label}
                  </Link>
                ) : (
                  <span aria-current="page" className="truncate text-ink-2">
                    {crumb.label}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          {eyebrow ? <p className="text-xs font-medium uppercase tracking-[0.14em] text-ink-3">{eyebrow}</p> : null}
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-[1.75rem] font-semibold leading-tight tracking-tight text-ink after:mt-1.5 after:block after:h-1 after:w-10 after:rounded-full after:bg-nirmaan-yellow sm:text-[2rem]">{title}</h1>
            {meta}
          </div>
          {description ? <div className="max-w-3xl text-sm text-ink-3">{description}</div> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}
