import Link from "next/link";
import { FileClock } from "lucide-react";
import { auditQuerySchema, type AuditLogResponse } from "@nirman/shared";
import { AuditFeed } from "@/components/admin/audit-feed";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { getAdminData } from "../admin-api";

const filters = [
  { name: "action", label: "Action", example: "disable" },
  { name: "entityType", label: "Record type", example: "user" },
  { name: "entityId", label: "Record ID" },
  { name: "actorId", label: "Actor ID" },
  { name: "from", label: "From date", type: "date" },
  { name: "to", label: "To date", type: "date" },
] as const;

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const params = new URLSearchParams();
  const entries = [...filters.map(({ name }) => name), "cursor"];
  for (const name of entries) {
    const value = query[name];
    if (typeof value === "string" && value.trim()) params.set(name, value.trim());
  }

  const parsed = auditQuerySchema.safeParse(Object.fromEntries(params));
  const from = params.get("from");
  const to = params.get("to");
  const dateRangeInvalid = from && to && from > to;
  const audit = parsed.success && !dateRangeInvalid
    ? await getAdminData<AuditLogResponse>(`/api/audit?${params}`)
    : null;
  const paged = params.has("cursor");
  const filterParams = new URLSearchParams(params);
  filterParams.delete("cursor");
  const nextParams = new URLSearchParams(filterParams);
  if (audit?.nextCursor) nextParams.set("cursor", audit.nextCursor);

  return (
    <>
      <PageHeader title="Audit log" description="Read-only history of actions across Nirmaan." />
      <Card className="border-border shadow-none">
        <CardHeader><CardTitle>Filter activity</CardTitle></CardHeader>
        <CardContent>
          <form key={filterParams.toString()} action="/admin/audit" aria-label="Audit filters" className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filters.map((filter) => (
                <div className="min-w-0 space-y-1.5" key={filter.name}>
                  <Label htmlFor={`audit-${filter.name}`}>{filter.label}</Label>
                  <Input
                    id={`audit-${filter.name}`}
                    name={filter.name}
                    type={"type" in filter ? filter.type : "text"}
                    className="min-w-0"
                    defaultValue={filterParams.get(filter.name) ?? ""}
                    maxLength={64}
                    placeholder={"example" in filter ? filter.example : undefined}
                  />
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">Dates use UTC. Text filters match exact values.</p>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">Apply filters</Button>
              <Link href="/admin/audit" className={buttonVariants({ variant: "outline" })}>Clear filters</Link>
            </div>
          </form>
        </CardContent>
      </Card>
      {!audit ? (
        <Alert title="Check the filters" role="alert" variant="error">
          {dateRangeInvalid ? "The end date must be on or after the start date." : parsed.error?.issues[0]?.message}
        </Alert>
      ) : (
        <>
          {audit.entries.length ? (
            <AuditFeed entries={audit.entries} />
          ) : (
            <EmptyState icon={FileClock} title="No audit entries found" description="Change the filters to search the audit history." />
          )}
          {(paged || audit.nextCursor) && (
            <nav aria-label="Audit pages" className="flex flex-wrap gap-2">
              {paged && (
                <Link href={`/admin/audit?${filterParams}`} className={buttonVariants({ variant: "outline" })}>Newest entries</Link>
              )}
              {audit.nextCursor && (
                <Link href={`/admin/audit?${nextParams}`} className={buttonVariants({ variant: "outline" })}>Older entries</Link>
              )}
            </nav>
          )}
        </>
      )}
    </>
  );
}
