"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock, Keyboard, RotateCcw, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import { cn } from "@/lib/utils";

export interface QueueEntry {
  submissionId: string;
  projectName: string;
  projectCode: string;
  period: string;
  submittedByName: string;
  waitingDays: number;
  isCorrection: boolean;
}

const PAGE_SIZE = 25;
const hrefFor = (id: string, pageNumber: number) => {
  const params = new URLSearchParams();
  if (pageNumber > 1) params.set("page", String(pageNumber));
  params.set("id", id);
  return `/reviews?${params.toString()}`;
};

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
}

/**
 * The queue beside the open update. J / K move through it, A picks "Approve" and moves to the
 * Save button so one more Enter confirms. Keys are ignored while typing in a field.
 */
export function QueueList({
  entries,
  selectedId,
  pageNumber,
  total,
}: {
  entries: QueueEntry[];
  selectedId: string;
  pageNumber: number;
  total: number;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const firstRender = useRef(true);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const visible = entries.filter((e) => {
    const text = `${e.projectName} ${e.projectCode} ${e.submittedByName} ${e.period}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });

  // When another update opens, move focus to its heading so screen readers announce it.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    document.getElementById("review-detail-heading")?.focus();
  }, [selectedId]);

  useEffect(() => {
    function onKey(event: KeyboardEvent): void {
      if (isTyping(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
      const key = event.key.toLowerCase();
      const index = visible.findIndex((e) => e.submissionId === selectedId);
      if (key === "j" || key === "k") {
        const next = visible[key === "j" ? index + 1 : index - 1];
        if (next) {
          event.preventDefault();
          router.push(hrefFor(next.submissionId, pageNumber), { scroll: false });
        }
      } else if (key === "a") {
        const approve = document.querySelector<HTMLInputElement>("#review-decision input[value='APPROVED']");
        if (approve) {
          event.preventDefault();
          approve.click();
          document.querySelector<HTMLButtonElement>("#review-decision button[type='submit']")?.focus();
        }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible, selectedId, pageNumber, router]);

  function changePage(targetPage: number): void {
    const params = new URLSearchParams();
    if (targetPage > 1) params.set("page", String(targetPage));
    const queryString = params.toString();
    router.push(`/reviews${queryString ? `?${queryString}` : ""}`, { scroll: false });
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Filter this review page"
          placeholder="Filter this page"
          className="h-10 w-full rounded-lg border border-line-strong bg-surface pl-9 pr-3 text-sm shadow-sm placeholder:text-ink-3 focus-visible:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
        />
      </div>
      <p className="text-xs text-ink-3" aria-live="polite">
        {visible.length === entries.length
          ? `${entries.length} on this page · ${total} waiting, oldest first`
          : `${visible.length} of ${entries.length} on this page · ${total} total`}
      </p>

      <ul className="space-y-2" aria-label="Updates waiting for review">
        {visible.map((entry) => {
          const selected = entry.submissionId === selectedId;
          return (
            <li key={entry.submissionId}>
              <Link
                href={hrefFor(entry.submissionId, pageNumber)}
                scroll={false}
                aria-current={selected ? "true" : undefined}
                className={cn(
                  "block rounded-xl border bg-surface p-3.5 shadow-card transition-[border-color,box-shadow,background-color]",
                  selected ? "border-brand bg-brand-soft ring-1 ring-brand" : "border-line hover:border-line-strong hover:shadow-md"
                )}
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="min-w-0">
                    <span className="block text-xs font-medium text-ink-3">{entry.projectCode}</span>
                    <span className="block truncate text-sm font-semibold text-ink">{entry.projectName}</span>
                  </span>
                  <Badge variant={entry.waitingDays >= 7 ? "warning" : "secondary"}>
                    <Clock aria-hidden="true" />
                    {entry.waitingDays === 0 ? "Today" : `${entry.waitingDays} ${entry.waitingDays === 1 ? "day" : "days"}`}
                    <span className="sr-only"> waiting</span>
                  </Badge>
                </span>
                <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-3">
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
      {visible.length === 0 ? <p className="py-4 text-center text-sm text-ink-3">No updates match &ldquo;{query}&rdquo;.</p> : null}
      <Pagination page={pageNumber} pageSize={PAGE_SIZE} total={total} onPageChange={changePage} noun="updates" />

      <details className="hidden rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink-3 lg:block">
        <summary className="flex cursor-pointer items-center gap-2 font-medium text-ink-2">
          <Keyboard className="h-4 w-4" aria-hidden="true" />
          Keyboard shortcuts
        </summary>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          <dt><kbd className="rounded border border-line px-1">J</kbd> / <kbd className="rounded border border-line px-1">K</kbd></dt>
          <dd>Next / previous update</dd>
          <dt><kbd className="rounded border border-line px-1">A</kbd></dt>
          <dd>Choose Approve, then Enter saves</dd>
          <dt><kbd className="rounded border border-line px-1">Ctrl K</kbd></dt>
          <dd>Filter this page</dd>
        </dl>
      </details>
    </div>
  );
}
