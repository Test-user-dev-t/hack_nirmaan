"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, Inbox } from "lucide-react";
import { formatDate, type PageInfo, type SubmissionListItem } from "@nirman/shared";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { apiGet } from "@/lib/api-client";
import { toast } from "@/components/ui/toast";
import { StateBadge } from "./state-badge";

const PAGE_SIZE = 25;

export function SubmissionHistory({
  projectId,
  initialSubmissions,
  initialPage,
  defaultOpen,
}: {
  projectId: string;
  initialSubmissions: SubmissionListItem[];
  initialPage: PageInfo;
  defaultOpen: boolean;
}) {
  const [submissions, setSubmissions] = useState(initialSubmissions);
  const [page, setPage] = useState(initialPage);
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [loading, setLoading] = useState(false);

  async function fetchPage(pageIndex: number, cursor: string | null): Promise<void> {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
      if (cursor) params.set("cursor", cursor);
      const data = await apiGet<{ submissions: SubmissionListItem[]; page: PageInfo }>(
        `/api/projects/${encodeURIComponent(projectId)}/submissions?${params.toString()}`
      );
      setSubmissions(data.submissions);
      setPage(data.page);
      setCursors((previous) => [...previous.slice(0, pageIndex), cursor]);
    } catch (error) {
      toast.error("Could not load submission history", error instanceof Error ? error.message : "Try again.");
    } finally {
      setLoading(false);
    }
  }

  const pageNumber = cursors.length;

  function goToPage(targetPage: number): void {
    if (targetPage > pageNumber && page.nextCursor) {
      void fetchPage(pageNumber, page.nextCursor);
    } else if (targetPage < pageNumber) {
      void fetchPage(targetPage - 1, cursors[targetPage - 1] ?? null);
    }
  }

  return (
    <Card className="overflow-hidden">
      <details open={defaultOpen} className="group">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-ink">Submission history</span>
            <span className="mt-0.5 block text-xs text-ink-3">
              {initialPage.total.toLocaleString("en-IN")} updates, newest first
            </span>
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-ink-3 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="animate-fade border-t border-line">
          {submissions.length === 0 ? (
            <div className="px-5 py-4">
              <EmptyState icon={Inbox} title="Nothing submitted yet" description="Updates sent from the field appear here." />
            </div>
          ) : (
            <>
              <Table caption="Submission history">
                <THead>
                  <tr>
                    <TH>Period</TH>
                    <TH className="hidden sm:table-cell">Sent by</TH>
                    <TH className="hidden md:table-cell">Sent on</TH>
                    <TH>State</TH>
                  </tr>
                </THead>
                <TBody>
                  {submissions.map((item) => (
                    <TR key={item.id} className="animate-fade">
                      <TD>
                        <Link href={`/projects/${projectId}/submissions/${item.id}`} className="font-medium text-ink hover:text-brand-ink hover:underline">
                          {formatDate(item.periodStart)} to {formatDate(item.periodEnd)}
                        </Link>
                        <span className="mt-0.5 block text-xs text-ink-3 md:hidden">
                          {item.submittedByName} · {formatDate(item.submittedAt)}
                        </span>
                        {item.supersedesId ? <span className="block text-xs text-ink-3">Correction of an earlier submission</span> : null}
                        {item.supersededById ? <span className="block text-xs text-warn-ink">Corrected by a newer submission</span> : null}
                      </TD>
                      <TD className="hidden sm:table-cell">{item.submittedByName}</TD>
                      <TD className="hidden md:table-cell tabular-nums">{formatDate(item.submittedAt)}</TD>
                      <TD><StateBadge state={item.state} /></TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
              <Pagination page={pageNumber} pageSize={PAGE_SIZE} total={page.total} onPageChange={goToPage} disabled={loading} noun="updates" />
            </>
          )}
        </div>
      </details>
    </Card>
  );
}
