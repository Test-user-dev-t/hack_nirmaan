"use client";

import { useState } from "react";
import type { AuditLogEntry, AuditLogResponse } from "@nirman/shared";
import { apiGet } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { toast } from "@/components/ui/toast";

const PAGE_SIZE = 50;

export function AuditWorkspace({ initialData }: { initialData: AuditLogResponse }) {
  const [entries, setEntries] = useState<AuditLogEntry[]>(initialData.entries);
  const [nextCursor, setNextCursor] = useState<string | null>(initialData.nextCursor);
  const [total, setTotal] = useState(initialData.total);
  // The log pages by keyset, so remember the cursor each page started from to step back.
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [entityType, setEntityType] = useState("");
  const [action, setAction] = useState("");
  const [loading, setLoading] = useState(false);

  async function fetchPage(pageIndex: number, cursor: string | null): Promise<void> {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("limit", String(PAGE_SIZE));
      if (entityType.trim()) params.set("entityType", entityType.trim());
      if (action.trim()) params.set("action", action.trim());
      if (cursor) params.set("cursor", cursor);
      const data = await apiGet<AuditLogResponse>(`/api/audit?${params.toString()}`);
      setEntries(data.entries);
      setNextCursor(data.nextCursor);
      setTotal(data.total);
      setCursors((prev) => [...prev.slice(0, pageIndex), cursor]);
    } catch (e) {
      toast.error("Could not load audit log", e instanceof Error ? e.message : "Try again.");
    } finally {
      setLoading(false);
    }
  }

  const pageNumber = cursors.length;

  function goTo(page: number): void {
    if (page > pageNumber && nextCursor) void fetchPage(pageNumber, nextCursor);
    else if (page < pageNumber) void fetchPage(page - 1, cursors[page - 1] ?? null);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="GOVERNANCE TRAIL"
        title="Activity log"
        description="Append-only audit trail enforced by PostgreSQL triggers. Admin only."
      />

      <Card>
        <CardHeader>
          <CardTitle>Audit events ({total.toLocaleString("en-IN")})</CardTitle>
          <CardDescription>Filter by entity type or action.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void fetchPage(0, null);
            }}
            className="flex flex-wrap gap-2"
          >
            <Input
              className="max-w-xs"
              placeholder="Entity type (e.g. submission, project)"
              value={entityType}
              onChange={(e) => setEntityType(e.target.value)}
            />
            <Input
              className="max-w-xs"
              placeholder="Action (e.g. create, review)"
              value={action}
              onChange={(e) => setAction(e.target.value)}
            />
            <Button type="submit" variant="outline" disabled={loading}>
              Filter
            </Button>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-ink-3">
                  <th className="py-2 pr-4">When</th>
                  <th className="py-2 pr-4">Actor</th>
                  <th className="py-2 pr-4">Entity</th>
                  <th className="py-2 pr-4">Action</th>
                  <th className="py-2">Entity ID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {entries.map((entry) => (
                  <tr key={entry.id}>
                    <td className="figures py-3 pr-4 text-xs text-ink-3">{entry.createdAt}</td>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-ink">{entry.actorName ?? "System"}</p>
                      {entry.actorRole ? <p className="text-xs text-ink-3">{entry.actorRole}</p> : null}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge variant="secondary">{entry.entityType}</Badge>
                    </td>
                    <td className="py-3 pr-4 font-medium text-ink">{entry.action}</td>
                    <td className="py-3 font-mono text-xs text-ink-3">{entry.entityId}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

        </CardContent>
        <Pagination page={pageNumber} pageSize={PAGE_SIZE} total={total} onPageChange={goTo} disabled={loading} noun="entries" />
      </Card>
    </div>
  );
}
