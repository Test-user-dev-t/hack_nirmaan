import { FilePenLine, History } from "lucide-react";
import { formatAmount, formatDate, type CommitmentDto, type ProjectDetail } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { ChangeTargetForm } from "./change-target-form";

function Acknowledgement({ version }: { version: CommitmentDto }) {
  return version.version === 1
    ? <span className="text-muted-foreground">Baseline</span>
    : <Badge variant="secondary">Unavailable</Badge>;
}

export function CommitmentsSection({ project, canManage }: { project: ProjectDetail; canManage: boolean }) {
  const current = project.kpis.flatMap((kpi) => kpi.current ? [{ kpi, version: kpi.current, original: kpi.commitments.at(-1) ?? kpi.current }] : []);
  const history = project.kpis
    .flatMap((kpi) => kpi.commitments.map((version) => ({ kpi, version })))
    .sort((a, b) => b.version.createdAt.localeCompare(a.version.createdAt) || b.version.version - a.version.version);
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Commitment change log</CardTitle>
          <CardDescription>Each revision keeps the original target and records its own deadline and reason.</CardDescription>
        </CardHeader>
        {current.length === 0 ? (
          <CardContent><EmptyState icon={FilePenLine} title="No donor commitments yet" description="Add an indicator with a target to record its first commitment." /></CardContent>
        ) : (
          <>
            <Table caption="Original and current commitments">
              <THead><tr><TH>Deliverable</TH><TH>Original target</TH><TH>Current target</TH><TH>Ops acknowledgement</TH></tr></THead>
              <TBody>
                {current.map(({ kpi, version, original }) => (
                  <TR key={kpi.id} id={canManage ? undefined : `commitment-${kpi.id}`}>
                    <TD className="font-medium"><a href={`#commitment-${kpi.id}`} className="text-primary hover:underline">{kpi.name}</a></TD>
                    <TD className="tabular-nums">{formatAmount(original.targetValue)} {kpi.unit}<span className="block text-xs text-muted-foreground">{formatDate(original.deadline)}</span></TD>
                    <TD className="tabular-nums">{formatAmount(version.targetValue)} {kpi.unit}<span className="block text-xs text-muted-foreground">{formatDate(version.deadline)}</span></TD>
                    <TD><Acknowledgement version={version} /></TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            {canManage ? (
              <CardContent className="space-y-2 pt-4">
                {current.map(({ kpi, version }) => (
                  <details key={kpi.id} className="scroll-mt-5 rounded-lg border border-border p-3" id={`commitment-${kpi.id}`}>
                    <summary className="cursor-pointer font-semibold text-sm text-primary">Revise {kpi.name}</summary>
                    <div className="mt-3"><ChangeTargetForm projectId={project.id} kpiId={kpi.id} currentTarget={version.targetValue} currentDeadline={version.deadline} /></div>
                  </details>
                ))}
              </CardContent>
            ) : null}
          </>
        )}
      </Card>
      <Card>
        <CardHeader><CardTitle>Version history</CardTitle></CardHeader>
        <CardContent>
          {history.length ? (
            <ol className="space-y-3">
              {history.map(({ kpi, version }) => (
                <li className="rounded-lg border border-border p-3 text-sm" key={version.id}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="font-semibold"><span className="font-mono text-muted-foreground">v{version.version}</span> · {kpi.name}</p>
                    <Acknowledgement version={version} />
                  </div>
                  <p className="mt-1 tabular-nums">{formatAmount(version.targetValue)} {kpi.unit} · Due {formatDate(version.deadline)}</p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-muted-foreground">{version.reason}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{version.changedByName} · {formatDate(version.createdAt)}</p>
                </li>
              ))}
            </ol>
          ) : <EmptyState icon={History} title="No versions recorded" description="Baseline commitments and revisions appear here." />}
        </CardContent>
      </Card>
    </div>
  );
}
