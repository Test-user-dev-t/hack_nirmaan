"use client";

import { useEffect, useId, useRef, useState } from "react";
import { NavigationLink } from "@/components/feedback/navigation-link";
import { useRouter } from "next/navigation";
import { Clock, Keyboard, RotateCcw, Search } from "lucide-react";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface QueueEntry {
  submissionId: string;
  partners: string[];
  projectName: string;
  projectCode: string;
  period: string;
  submittedByName: string;
  waitingDays: number;
  isCorrection: boolean;
}

const hrefFor = (id: string) => `/reviews?id=${encodeURIComponent(id)}`;

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
}

/**
 * The queue beside the open update. J / K move through it, A picks "Approve" and moves to the
 * Save button so one more Enter confirms. Keys are ignored while typing in a field.
 */
export function QueueList({ entries, selectedId }: { entries: QueueEntry[]; selectedId: string }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [partner, setPartner] = useState("");
  const filterId = useId();
  const partners = [...new Set(entries.flatMap((entry) => entry.partners))].sort();
  const firstRender = useRef(true);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const visible = entries.filter((e) => {
    const text = `${e.projectName} ${e.projectCode} ${e.submittedByName} ${e.period}`.toLowerCase();
    return (!partner || e.partners.includes(partner)) && words.every((w) => text.includes(w));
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
          router.push(hrefFor(next.submissionId), { scroll: false });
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
  }, [visible, selectedId, router]);

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Search review queue"
          placeholder="Project, code or person"
          className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm shadow-sm placeholder:text-slate-400 focus-visible:border-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30"
        />
      </div>
      {partners.length > 0 ? (
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor={filterId}>CSR partner</Label>
          <NativeSelect className="min-w-0" id={filterId} value={partner} onChange={(event) => setPartner(event.target.value)}>
            <option value="">All CSR partners</option>
            {partners.map((name) => <option key={name}>{name}</option>)}
          </NativeSelect>
        </div>
      ) : null}
      <p className="text-xs text-slate-500" aria-live="polite">
        {visible.length === entries.length ? `${entries.length} waiting, oldest first` : `${visible.length} of ${entries.length} shown`}
      </p>

      <ul className="space-y-2" aria-label="Updates waiting for review">
        {visible.map((entry) => {
          const selected = entry.submissionId === selectedId;
          return (
            <li key={entry.submissionId}>
              <NavigationLink
                href={hrefFor(entry.submissionId)}
                scroll={false}
                aria-current={selected ? "true" : undefined}
                className={cn(
                  "block rounded-xl border bg-white p-3.5 shadow-card transition-[border-color,box-shadow,background-color]",
                  selected ? "border-emerald-700 bg-emerald-50/70 ring-1 ring-emerald-700" : "border-slate-200 hover:border-slate-300 hover:shadow-md"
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
                  <span>{[...entry.partners, `By ${entry.submittedByName}`].join(" · ")}</span>
                  {entry.isCorrection ? (
                    <Badge variant="warning">
                      <RotateCcw aria-hidden="true" />
                      Correction
                    </Badge>
                  ) : null}
                </span>
              </NavigationLink>
            </li>
          );
        })}
      </ul>
      {visible.length === 0 ? <p className="py-4 text-center text-sm text-slate-500">No updates match these filters.</p> : null}

      <details className="hidden rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600 lg:block">
        <summary className="flex cursor-pointer items-center gap-2 font-medium text-slate-700">
          <Keyboard className="h-4 w-4" aria-hidden="true" />
          Keyboard shortcuts
        </summary>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          <dt><kbd className="rounded border border-slate-200 px-1">J</kbd> / <kbd className="rounded border border-slate-200 px-1">K</kbd></dt>
          <dd>Next / previous update</dd>
          <dt><kbd className="rounded border border-slate-200 px-1">A</kbd></dt>
          <dd>Choose Approve, then Enter saves</dd>
          <dt><kbd className="rounded border border-slate-200 px-1">Ctrl K</kbd></dt>
          <dd>Search everything</dd>
        </dl>
      </details>
    </div>
  );
}
