"use client";

import { useEffect, useState } from "react";
import { Download, Eye, ScrollText } from "lucide-react";
import { ROLE_LABELS, formatDate, type AuditLogEntry, type AuditLogResponse, type PeopleOptions } from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { apiGet } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { auditDiff } from "./audit-diff";

const emptyFilters = () => ({ entityType: "", action: "", actorId: "", entityId: "", from: "", to: "" });
type Filters = ReturnType<typeof emptyFilters>;

function queryString(filters: Filters) {
  return new URLSearchParams(Object.entries(filters).map(([key, value]) => [key, value.trim()]).filter(([, value]) => value));
}

export function AuditPanel({ people }: { people: PeopleOptions }) {
  const [draft, setDraft] = useState(emptyFilters);
  const [request, setRequest] = useState<{ filters: Filters; cursor: string | null }>({ filters: emptyFilters(), cursor: null });
  const [applied, setApplied] = useState<Filters | null>(null);
  const [entries, setEntries] = useState<AuditLogEntry[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [inspected, setInspected] = useState<AuditLogEntry | null>(null);

  useEffect(() => {
    let current = true;
    const params = queryString(request.filters);
    params.set("limit", "30");
    if (request.cursor) params.set("cursor", request.cursor);
    apiGet<AuditLogResponse>(`/api/audit?${params}`)
      .then((response) => {
        if (!current) return;
        setEntries((previous) => request.cursor ? [...previous, ...response.entries] : response.entries);
        setCursor(response.nextCursor);
        setApplied(request.filters);
      })
      .catch((err: unknown) => {
        if (current) setError(err instanceof ApiRequestError ? err.message : "Could not load the audit log.");
      })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [request]);

  function load(filters: Filters, next: string | null = null) {
    setError("");
    setLoading(true);
    setRequest({ filters, cursor: next });
  }

  const actorOptions = [...new Map([...people.staff, ...people.people].map((person) => [person.id, person])).values()]
    .sort((a, b) => a.name.localeCompare(b.name));
  const inspect = (entry: AuditLogEntry) => (
    <Button size="sm" variant="outline" onClick={() => setInspected(entry)}><Eye aria-hidden="true" /> Inspect diff</Button>
  );

  return (
    <Card className="overflow-hidden">
      <CardHeader actions={applied && !loading ? (
        <a href={`/api/audit/export.csv?${queryString(applied)}`} download className={buttonVariants({ variant: "outline", size: "sm" })}>
          <Download aria-hidden="true" /> Export filtered CSV
        </a>
      ) : undefined}>
        <CardTitle>Governance audit log</CardTitle>
        <CardDescription>Find who made a change, when it happened and which details changed.</CardDescription>
      </CardHeader>
      <CardContent className="border-b border-slate-200 bg-slate-50/60">
        <form onSubmit={(event) => { event.preventDefault(); load(draft); }} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {([
            ["entityType", "Entity type", "project, user, report_due"],
            ["action", "Action", "create, approve, disable"],
            ["entityId", "Entity ID", ""],
          ] as const).map(([field, label, placeholder]) => (
            <div className="min-w-0 space-y-1" key={field}>
              <Label htmlFor={`audit-${field}`}>{label}</Label>
              <Input id={`audit-${field}`} value={draft[field]} className="placeholder:text-slate-600" placeholder={placeholder} maxLength={64} onChange={(event) => setDraft({ ...draft, [field]: event.target.value })} />
            </div>
          ))}
          <div className="min-w-0 space-y-1">
            <Label htmlFor="audit-actor">Changed by</Label>
            <NativeSelect id="audit-actor" value={draft.actorId} onChange={(event) => setDraft({ ...draft, actorId: event.target.value })}>
              <option value="">Anyone</option>
              {actorOptions.map(({ id, name, email }) => <option key={id} value={id}>{name} ({email})</option>)}
            </NativeSelect>
          </div>
          {([["from", "From date (UTC)"], ["to", "Through date (UTC)"]] as const).map(([field, label]) => (
            <div className="min-w-0 space-y-1" key={field}>
              <Label htmlFor={`audit-${field}`}>{label}</Label>
              <Input id={`audit-${field}`} type="date" value={draft[field]} onChange={(event) => setDraft({ ...draft, [field]: event.target.value })} />
            </div>
          ))}
          <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-3">
            <Button type="submit" size="sm" loading={loading}>Apply filters</Button>
            <Button type="button" size="sm" variant="ghost" disabled={loading} onClick={() => {
              const empty = emptyFilters();
              setDraft(empty);
              load(empty);
            }}>Clear filters</Button>
          </div>
        </form>
      </CardContent>
      {error ? (
        <CardContent><Alert variant="error" role="alert" title={error}>
          <Button size="sm" variant="outline" onClick={() => load(request.filters, request.cursor)}>Try again</Button>
        </Alert></CardContent>
      ) : null}
      {loading && entries.length === 0 ? <CardContent><p role="status" className="text-sm text-slate-600">Loading audit log…</p></CardContent> : null}
      {!loading && !error && entries.length === 0 ? (
        <CardContent><EmptyState icon={ScrollText} title="No changes match these filters" description="Try another action, date range or person." /></CardContent>
      ) : null}
      {entries.length > 0 ? (
        <>
          <ul className="space-y-3 p-4 lg:hidden">
            {entries.map((entry) => (
              <li key={entry.id} className="space-y-2 rounded-lg border border-slate-200 p-3">
                <p className="font-semibold text-slate-900">{entry.entityType} · {entry.action}</p>
                <p className="text-sm text-slate-600">{entry.actorName ?? "System"} · {formatDate(entry.createdAt)}</p>
                {inspect(entry)}
              </li>
            ))}
          </ul>
          <div className="hidden lg:block">
            <Table caption="Governance audit trail" density="compact">
              <THead><tr><TH>Date</TH><TH>Changed by</TH><TH>Entity</TH><TH>Action</TH><TH>Details</TH></tr></THead>
              <TBody>
                {entries.map((entry) => (
                  <TR key={entry.id}>
                    <TD className="text-sm text-slate-600">{formatDate(entry.createdAt)}</TD>
                    <TD><p>{entry.actorName ?? "System"}</p>{entry.actorRole ? <p className="text-xs text-slate-600">{ROLE_LABELS[entry.actorRole]}</p> : null}</TD>
                    <TD className="font-mono text-xs">{entry.entityType} · {entry.entityId.slice(0, 10)}</TD>
                    <TD><Badge variant="outline">{entry.action}</Badge></TD>
                    <TD>{inspect(entry)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
          {cursor && applied ? <CardContent className="flex justify-center border-t border-slate-200 py-3">
            <Button size="sm" variant="outline" loading={loading} onClick={() => load(applied, cursor)}>Load older entries</Button>
          </CardContent> : null}
        </>
      ) : null}

      <Drawer open={inspected !== null} onOpenChange={(open) => { if (!open) setInspected(null); }}>
        {inspected ? <AuditDetail entry={inspected} /> : null}
      </Drawer>
    </Card>
  );
}

function AuditDetail({ entry }: { entry: AuditLogEntry }) {
  const diff = auditDiff(entry.beforeJson, entry.afterJson);
  const [fullOpen, setFullOpen] = useState(false);
  return (
    <DrawerContent title={`Audit: ${entry.entityType} · ${entry.action}`} description={`${entry.actorName ?? "System"} · ${formatDate(entry.createdAt)}`}>
      <dl className="mb-4 grid gap-2 rounded-lg border border-slate-200 p-3 text-sm">
        <div><dt className="text-slate-600">Entity ID</dt><dd className="break-all font-mono">{entry.entityId}</dd></div>
        <div><dt className="text-slate-600">IP address</dt><dd>{entry.ipAddress ?? "Unavailable"}</dd></div>
      </dl>
      {diff.fields.length > 0 ? (
        <div className="space-y-3">
          <p className="break-words text-sm text-slate-700"><strong>Changed fields</strong> · {diff.fields.join(", ")}</p>
          {([["Before changes", diff.before], ["After changes", diff.after]] as const).map(([label, values]) => (
            <div key={label}>
              <p className="mb-1 text-sm font-semibold text-slate-800">{label}</p>
              <pre tabIndex={0} aria-label={label} className="max-h-56 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800">
                {Object.keys(values).length ? JSON.stringify(values, null, 2) : "No values"}
              </pre>
            </div>
          ))}
        </div>
      ) : <p className="text-sm text-slate-600">This event recorded no changed values.</p>}
      {(entry.beforeJson != null || entry.afterJson != null) ? (
        <details className="mt-4 text-sm" onToggle={(event) => setFullOpen(event.currentTarget.open)}>
          <summary className="cursor-pointer font-medium">Full record</summary>
          {fullOpen ? <pre tabIndex={0} aria-label="Full audit record" className="mt-2 max-h-64 overflow-auto rounded-lg border border-slate-200 p-3 text-xs">
            {JSON.stringify({ before: entry.beforeJson, after: entry.afterJson }, null, 2)}
          </pre> : null}
        </details>
      ) : null}
    </DrawerContent>
  );
}
