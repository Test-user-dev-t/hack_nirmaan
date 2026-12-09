import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/** What to show when a list has nothing in it yet, and what to do about it. */
export function EmptyState({
  icon: Icon,
  title,
  heading: Heading = "p",
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  heading?: "p" | "h1";
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/50 px-6 py-10 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-400 shadow-card" aria-hidden="true">
        <Icon className="h-5 w-5" />
      </span>
      <Heading className="mt-3 text-sm font-semibold text-slate-900">{title}</Heading>
      {description ? <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
