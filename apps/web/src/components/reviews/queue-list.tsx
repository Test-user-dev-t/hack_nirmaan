import Link from "next/link";
import { Clock, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface QueueEntry {
  submissionId: string;
  projectName: string;
  projectCode: string;
  period: string;
  submittedByName: string;
  waitingDays: number;
  isCorrection: boolean;
  href: string;
}

export function QueueList({ entries, selectedId }: { entries: QueueEntry[]; selectedId: string }) {
  return (
    <div className="space-y-3">
      <ul className="space-y-2" aria-label="Updates waiting for review">
        {entries.map((entry) => {
          const selected = entry.submissionId === selectedId;
          return (
            <li key={entry.submissionId}>
              <Link
                href={entry.href}
                scroll={false}
                aria-current={selected ? "true" : undefined}
                className={cn(
                  "block rounded-xl border bg-white p-3.5 shadow-card transition-[border-color,box-shadow,background-color]",
                  selected ? "border-indigo-400 bg-indigo-50/40 ring-1 ring-indigo-400" : "border-slate-200 hover:border-slate-300 hover:shadow-md"
                )}
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="min-w-0">
                    <span className="block text-xs font-medium text-slate-500">{entry.projectCode}</span>
                    <span className="block truncate text-sm font-semibold text-slate-900">{entry.projectName}</span>
                  </span>
                  <Badge variant={entry.waitingDays >= 7 ? "warning" : "secondary"}>
                    <Clock aria-hidden="true" />
                    {entry.waitingDays === 0 ? "Today" : `${entry.waitingDays} ${entry.waitingDays === 1 ? "day" : "days"}`}
                    <span className="sr-only"> waiting</span>
                  </Badge>
                </span>
                <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                  <span className="tabular-nums">{entry.period}</span>
                  <span aria-hidden="true">·</span>
                  <span>{entry.submittedByName}</span>
                  {entry.isCorrection ? (
                    <Badge variant="warning">
                      <RotateCcw aria-hidden="true" />
                      Correction
                    </Badge>
                  ) : null}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
