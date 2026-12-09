import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * What to show when a list has nothing in it, and what to do about it. Three kinds:
 * "first-use" (nothing yet: say what will appear and how to add the first one),
 * "no-results" (a search or filter found nothing: offer to clear it),
 * "done" (everything handled: say so, with no alarm).
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  kind = "first-use",
  className,
}: {
  icon: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  kind?: "first-use" | "no-results" | "done";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-12 text-center",
        kind === "done" ? "border-ok/30 bg-ok-soft/40" : "border-line-strong bg-surface-2/40",
        className
      )}
    >
      <span
        className={cn(
          "flex h-12 w-12 items-center justify-center rounded-full shadow-xs",
          kind === "done" ? "bg-surface text-ok-ink" : "bg-surface text-ink-3"
        )}
        aria-hidden="true"
      >
        <Icon className="h-5 w-5" />
      </span>
      <p className="mt-4 text-sm font-semibold text-ink">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-sm text-ink-3">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
