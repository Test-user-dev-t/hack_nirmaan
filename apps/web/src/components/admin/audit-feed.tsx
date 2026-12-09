import { ROLE_LABELS, type AuditLogEntry } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

const dateTime = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

const actionLabels: Record<string, string> = {
  create: "Created",
  disable: "Deactivated",
  enable: "Reactivated",
  role_change: "Changed role",
};

export function AuditFeed({ entries }: { entries: AuditLogEntry[] }) {
  return (
    <Card className="border-border shadow-none">
      <ol aria-label="Audit activity" className="divide-y divide-border">
        {entries.map((entry) => (
          <li key={entry.id} className="space-y-2 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="break-words text-sm font-semibold">
                  {actionLabels[entry.action] ?? entry.action.replaceAll("_", " ")}
                </span>
                <Badge variant="secondary" className="break-all">{entry.entityType.replaceAll("_", " ")}</Badge>
              </div>
              <time dateTime={entry.createdAt} className="text-sm tabular-nums text-muted-foreground">
                {dateTime.format(new Date(entry.createdAt))} UTC
              </time>
            </div>
            <p className="break-words text-sm text-muted-foreground">
              {entry.actorName ?? entry.actorEmail ?? (entry.actorId ? "Unknown account" : "System")}
              {entry.actorRole && ` · ${ROLE_LABELS[entry.actorRole]}`}
            </p>
            <details className="text-sm">
              <summary className="w-fit cursor-pointer rounded font-medium text-primary">Entry details</summary>
              <dl className="mt-3 grid gap-3 text-muted-foreground sm:grid-cols-2">
                <div className="min-w-0">
                  <dt className="font-medium">Record ID</dt>
                  <dd className="break-all font-mono text-xs">{entry.entityId}</dd>
                </div>
                {entry.actorId && (
                  <div className="min-w-0">
                    <dt className="font-medium">Actor ID</dt>
                    <dd className="break-all font-mono text-xs">{entry.actorId}</dd>
                  </div>
                )}
                {entry.ipAddress && (
                  <div className="min-w-0">
                    <dt className="font-medium">IP address</dt>
                    <dd className="break-all">{entry.ipAddress}</dd>
                  </div>
                )}
                {entry.userAgent && (
                  <div className="min-w-0">
                    <dt className="font-medium">User agent</dt>
                    <dd className="break-words">{entry.userAgent}</dd>
                  </div>
                )}
                <div className="min-w-0">
                  <dt className="font-medium">Before</dt>
                  <dd className="whitespace-pre-wrap break-all rounded bg-muted p-2 font-mono text-xs">{entry.beforeJson == null ? "—" : JSON.stringify(entry.beforeJson, null, 2)}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="font-medium">After</dt>
                  <dd className="whitespace-pre-wrap break-all rounded bg-muted p-2 font-mono text-xs">{entry.afterJson == null ? "—" : JSON.stringify(entry.afterJson, null, 2)}</dd>
                </div>
              </dl>
            </details>
          </li>
        ))}
      </ol>
    </Card>
  );
}
