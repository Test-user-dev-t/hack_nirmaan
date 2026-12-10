import * as React from "react";
import { cn } from "@/lib/utils";

/** Data table. Scrolls sideways on small screens instead of squeezing columns. */
export function Table({
  className,
  caption,
  density = "comfortable",
  mobileCards,
  ...props
}: React.TableHTMLAttributes<HTMLTableElement> & {
  caption?: string;
  density?: "compact" | "comfortable";
  /** Semantic list of the same records shown below the md breakpoint. */
  mobileCards?: React.ReactNode;
}) {
  return (
    <>
      {mobileCards ? <div className="md:hidden print:hidden">{mobileCards}</div> : null}
      <div className={cn("-mx-px overflow-x-auto", mobileCards && "hidden md:block print:block")}>
        <table
          data-density={density}
          className={cn(
            "w-full border-collapse text-left text-sm",
            density === "compact" && "[&_td]:py-2 [&_th]:py-2",
            className
          )}
          {...props}
        >
          {caption ? <caption className="sr-only">{caption}</caption> : null}
          {props.children}
        </table>
      </div>
    </>
  );
}

export function THead({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={cn("border-y border-slate-200 bg-slate-50/80", className)} {...props} />;
}

export function TBody({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn("divide-y divide-slate-100", className)} {...props} />;
}

export function TR({ className, ...props }: React.HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={cn("transition-colors hover:bg-slate-50/70", className)} {...props} />;
}

export function TH({ className, ...props }: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      scope="col"
      className={cn("whitespace-nowrap px-4 py-2.5 text-xs font-medium uppercase tracking-wide text-slate-500 first:pl-5 last:pr-5", className)}
      {...props}
    />
  );
}

export function TD({ className, ...props }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn("px-4 py-3 align-middle text-slate-700 first:pl-5 last:pr-5", className)} {...props} />;
}

/** Right-aligned, tabular figures for numbers and money. */
export const numeric = "text-right tabular-nums";
