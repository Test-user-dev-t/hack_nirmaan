import * as React from "react";
import { cn } from "@/lib/utils";

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

/** Accessible form input primitive following shadcn/ui conventions. */
export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "h-10 py-2 flex w-full rounded-lg border border-outline bg-surface-container-lowest px-3 text-sm text-on-surface shadow-sm placeholder:text-on-surface-variant transition-colors focus-visible:border-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 disabled:cursor-not-allowed disabled:bg-surface-container-low disabled:opacity-60 aria-invalid:border-error aria-invalid:ring-red-500/20",
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";
