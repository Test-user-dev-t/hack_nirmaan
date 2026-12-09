import * as React from "react";
import { cn } from "@/lib/utils";

export type NativeSelectProps = React.SelectHTMLAttributes<HTMLSelectElement>;

/** Native select styled like the shadcn/ui inputs: keyboard and mobile friendly. */
export const NativeSelect = React.forwardRef<HTMLSelectElement, NativeSelectProps>(
  ({ className, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        "h-10 py-2 pr-8 flex w-full rounded-lg border border-slate-400 bg-white px-3 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 transition-colors focus-visible:border-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-60 aria-invalid:border-indigo-500 aria-invalid:ring-indigo-500/20",
        className
      )}
      {...props}
    />
  )
);
NativeSelect.displayName = "NativeSelect";
