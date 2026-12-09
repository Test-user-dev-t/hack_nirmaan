import * as React from "react";
import { cn } from "@/lib/utils";

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>;

/** Accessible multi-line input primitive following shadcn/ui conventions. */
export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        "min-h-24 py-2 flex w-full rounded-lg border border-outline bg-surface-container-lowest px-3 text-sm text-on-surface shadow-sm placeholder:text-on-surface-variant transition-colors focus-visible:border-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 disabled:cursor-not-allowed disabled:bg-surface-container-low disabled:opacity-60 aria-invalid:border-error aria-invalid:ring-red-500/20",
        className
      )}
      {...props}
    />
  )
);
Textarea.displayName = "Textarea";
