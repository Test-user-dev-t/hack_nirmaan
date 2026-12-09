import * as React from "react";
import { cn } from "@/lib/utils";

export type NativeSelectProps = React.SelectHTMLAttributes<HTMLSelectElement>;

/** Native select styled like the shadcn/ui inputs: keyboard and mobile friendly. */
export const NativeSelect = React.forwardRef<HTMLSelectElement, NativeSelectProps>(
  ({ className, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        "h-10 py-2 pr-8 flex w-full rounded-lg border border-outline bg-surface-container-lowest px-3 text-sm text-on-surface shadow-sm placeholder:text-on-surface-variant transition-colors focus-visible:border-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 disabled:cursor-not-allowed disabled:bg-surface-container-low disabled:opacity-60 aria-invalid:border-error aria-invalid:ring-red-500/20",
        className
      )}
      {...props}
    />
  )
);
NativeSelect.displayName = "NativeSelect";
