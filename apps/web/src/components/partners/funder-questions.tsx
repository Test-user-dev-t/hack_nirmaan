"use client";

import { useRef, useState } from "react";
import { formatDate } from "@nirman/shared";
import { ReportIssueControls } from "@/components/reports/report-issue-panel";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export interface FunderQuestion {
  id: string;
  projectName: string;
  periodStart: string;
  periodEnd: string;
  versionNo: number;
  issuedAt: string;
  waitingSince: string;
}

export function FunderQuestions({ partnerId, questions }: { partnerId: string; questions: FunderQuestion[] }) {
  const [answered, setAnswered] = useState<Record<string, string>>({});
  const list = useRef<HTMLUListElement>(null);
  const openQuestions = questions.filter((report) => answered[report.id] !== report.waitingSince);
  if (!openQuestions.length) return null;

  return (
    <Card className="border-amber-200">
      <CardHeader><CardTitle>Questions waiting for a reply <Badge variant="warning">{openQuestions.length}</Badge></CardTitle></CardHeader>
      <CardContent>
        <ul ref={list} className="space-y-3">
          {openQuestions.map((report) => {
            const period = `${formatDate(report.periodStart)} to ${formatDate(report.periodEnd)}`;
            return (
              <li key={report.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">{report.projectName}</p>
                  <p className="text-sm text-slate-600">{period} · Asked {formatDate(report.waitingSince)}</p>
                </div>
                <ReportIssueControls snapshotId={report.id} canManage issuedAt={report.issuedAt}
                  periodLabel={period} versionNo={report.versionNo} threadPartnerId={partnerId}
                  onReplySaved={() => {
                    setAnswered((current) => ({ ...current, [report.id]: report.waitingSince }));
                    requestAnimationFrame(() => {
                      (list.current?.querySelector("button") ?? document.getElementById("funder-timeline"))?.focus();
                    });
                  }}
                />
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
