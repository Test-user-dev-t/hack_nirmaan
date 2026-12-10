"use client";

import { useId, useState, type ReactNode } from "react";
import { BarChart3, Table2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export interface ChartTable {
  columns: string[];
  rows: (string | number)[][];
}

/**
 * A card that holds a chart and the same figures as a table. The table is the accessible twin:
 * screen readers, keyboard users and anyone who wants exact numbers can switch to it.
 */
export function ChartCard({
  title,
  description,
  table,
  children,
  footer,
  className,
}: {
  title: string;
  description?: ReactNode;
  table: ChartTable;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const id = useId();
  return (
    <Card className={cn("flex flex-col", className)}>
      <CardHeader
        actions={
          <div role="radiogroup" aria-label={`Show ${title.toLowerCase()} as`} className="inline-flex rounded-lg border border-line bg-surface-2 p-0.5">
            {(
              [
                ["chart", "Chart", BarChart3],
                ["table", "Table", Table2],
              ] as const
            ).map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={view === value}
                aria-controls={id}
                onClick={() => setView(value)}
                title={`Show as ${label.toLowerCase()}`}
                className={cn(
                  "flex h-7 w-8 items-center justify-center rounded-md transition-colors",
                  view === value ? "bg-surface text-ink shadow-xs" : "text-ink-3 hover:text-ink"
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="sr-only">{label}</span>
              </button>
            ))}
          </div>
        }
      >
        <CardTitle>{title}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent className="flex-1" id={id}>
        {view === "chart" ? (
          children
        ) : (
          <div className="max-h-80 overflow-auto rounded-lg border border-line">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">{title}</caption>
              <thead className="sticky top-0 bg-surface-2 text-xs uppercase tracking-wide text-ink-3">
                <tr>
                  {table.columns.map((column, i) => (
                    <th key={column} scope="col" className={cn("px-3 py-2 font-medium", i > 0 && "text-right")}>
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {table.rows.map((row, r) => (
                  <tr key={r}>
                    {row.map((cell, i) =>
                      i === 0 ? (
                        <th key={i} scope="row" className="px-3 py-2 font-normal text-ink-2">
                          {cell}
                        </th>
                      ) : (
                        <td key={i} className="figures px-3 py-2 text-right text-ink">
                          {typeof cell === "number" ? cell.toLocaleString("en-IN") : cell}
                        </td>
                      )
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
      {footer ? <div className="border-t border-line px-5 py-3 text-xs text-ink-3">{footer}</div> : null}
    </Card>
  );
}
