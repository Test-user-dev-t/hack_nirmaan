import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/** What to show when a list has nothing in it yet, and what to do about it. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted px-6 py-10 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-card text-muted-foreground shadow-card" aria-hidden="true">
        <Icon className="h-5 w-5" />
      </span>
      <p className="mt-3 text-sm font-semibold text-foreground">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
