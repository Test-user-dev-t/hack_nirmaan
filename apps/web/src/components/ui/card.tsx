import * as React from "react";
import { cn } from "@/lib/utils";

/** Card container primitive following shadcn/ui conventions. */
export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-xl border border-slate-200 bg-white text-slate-900 shadow-card", className)} {...props} />;
}

/** Card header. Put actions beside the title with `actions`. */
export function CardHeader({
  className,
  actions,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { actions?: React.ReactNode }) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-3 px-5 pb-4 pt-5", className)} {...props}>
      <div className="min-w-0 space-y-1">{children}</div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** Card title heading. */
export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={cn("flex items-baseline gap-2 text-base font-semibold leading-6 text-slate-900 before:size-2 before:shrink-0 before:rounded-sm before:bg-nirmaan-yellow", className)} {...props} />;
}

/** Card subtitle / description text. */
export function CardDescription({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-sm text-slate-500", className)} {...props} />;
}

/** Card body wrapper. */
export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-5 pb-5", className)} {...props} />;
}

/** Card footer, for form actions. */
export function CardFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex items-center gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3 rounded-b-xl", className)} {...props} />;
}
