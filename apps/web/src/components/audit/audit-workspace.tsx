"use client";

import { useState } from "react";
import type { AuditLogEntry, AuditLogResponse } from "@nirman/shared";
import { apiGet } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { toast } from "@/components/ui/toast";

export function AuditWorkspace({ initialData }: { initialData: AuditLogResponse }) {
  const [entries, setEntries] = useState<AuditLogEntry[]>(initialData.entries);
  const [nextCursor, setNextCursor] = useState<string | null>(initialData.nextCursor);
  const [entityType, setEntityType] = useState("");
  const [action, setAction] = useState("");
  const [loading, setLoading] = useState(false);

  async function fetchEntries(cursor?: string | null, reset = false): Promise<void> {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("limit", "50");
      if (entityType.trim()) params.set("entityType", entityType.trim());
      if (action.trim()) params.set("action", action.trim());
      if (cursor) params.set("cursor", cursor);
      const data = await apiGet<AuditLogResponse>(`/api/audit?${params.toString()}`);
      setEntries((prev) => (reset ? data.entries : [...prev, ...data.entries]));
      setNextCursor(data.nextCursor);
    } catch (e) {
      toast.error("Could not load audit log", e instanceof Error ? e.message : "Try again.");
    } finally {
      setLoading(false);
    }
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
          <CardTitle>Audit events</CardTitle>
          <CardDescription>Filter by entity type or action.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void fetchEntries(null, true);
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

          {nextCursor ? (
            <div className="flex justify-center pt-2">
              <Button variant="outline" onClick={() => void fetchEntries(nextCursor, false)} disabled={loading}>
                {loading ? "Loading…" : "Load older entries"}
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
