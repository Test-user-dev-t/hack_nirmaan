"use client";

import Link from "next/link";
import { useCallback } from "react";
import { FIELD_OUTCOME_LABELS, FIELD_STATE_LABELS, type FieldUpdate } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { getBlockers, getToday, getUpdate, getUpdates, useFieldResource } from "./field-data";
import { FieldCard, FieldData, FieldEmpty, FieldHeading, FieldLink, fieldDate, fieldMuted } from "./field-ui";
import { RaiseBlocker } from "./raise-blocker";

export const needsCorrection = (update: FieldUpdate) => update.state === "changes_requested" && !update.corrected;

export function CorrectionCard({ update }: { update: FieldUpdate }) {
  return (
    <FieldCard className="space-y-2 border-[#b91c1c]/40">
      <h3 className="text-sm font-semibold">Correction requested</h3>
      <p className={cn("text-[13px] whitespace-pre-wrap [overflow-wrap:anywhere]", fieldMuted)}>
        {update.periodLabel}{update.reviewerComment ? ` · ${update.reviewerComment}` : ""}
      </p>
      <FieldLink variant="outline" href={`/field/submit?correct=${encodeURIComponent(update.id)}`}>Correct update</FieldLink>
    </FieldCard>
  );
}

function UpdateBadge({ update }: { update: FieldUpdate }) {
  const tone = update.state === "approved" ? "success" : update.state === "changes_requested" ? "danger" : "info";
  return <Badge variant={update.corrected ? "secondary" : tone} className="shrink-0">{update.corrected ? "Corrected" : FIELD_STATE_LABELS[update.state]}</Badge>;
}

export function FieldAlerts() {
  const updates = useFieldResource(getUpdates);
  const blockers = useFieldResource(getBlockers);
  const site = useFieldResource(getToday);

  return (
    <>
      <FieldHeading title="Alerts" />
      <FieldData resource={updates}>
        {({ updates }) => {
          const corrections = updates.filter(needsCorrection);
          return (
            <>
              <section aria-labelledby="field-corrections" className="space-y-2">
                <h2 id="field-corrections" className="text-base font-semibold">Corrections</h2>
                {corrections.length ? corrections.map((update) => <CorrectionCard key={update.id} update={update} />)
                  : <FieldEmpty title="No corrections needed" />}
              </section>
              <section aria-labelledby="field-history" className="space-y-2">
                <h2 id="field-history" className="text-base font-semibold">Update history</h2>
                {updates.length ? (
                  <FieldCard className="p-0">
                    <ul className="divide-y divide-[#d5d3c9]">
                      {updates.map((update) => (
                        <li key={update.id}>
                          <Link className="flex min-h-14 flex-wrap items-center justify-between gap-2 p-3.5 outline-offset-[-3px] hover:bg-[#f4f3ee]" href={`/field/updates/${encodeURIComponent(update.id)}`}>
                            <span className="text-sm font-semibold">{update.periodLabel}</span>
                            <UpdateBadge update={update} />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </FieldCard>
                ) : <FieldEmpty title="No updates sent">Your submitted updates will appear here.</FieldEmpty>}
              </section>
            </>
          );
        }}
      </FieldData>

      <section aria-labelledby="field-blockers" className="space-y-2">
        <h2 id="field-blockers" className="text-base font-semibold">Site blockers</h2>
        <FieldData resource={blockers}>
          {({ blockers: items }) => items.length ? items.map((blocker) => (
            <FieldCard key={blocker.id} className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <h3 className="text-sm font-semibold [overflow-wrap:anywhere]">{blocker.activityTitle ?? "Site blocker"}</h3>
                <Badge variant={blocker.resolved ? "success" : "warning"}>{blocker.resolved ? "Resolved" : "Open"}</Badge>
              </div>
              <p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{blocker.body}</p>
              <p className={cn("text-xs", fieldMuted)}>{fieldDate(blocker.resolvedAt ?? blocker.raisedAt)}</p>
            </FieldCard>
          )) : <FieldEmpty title="No blockers reported" />}
        </FieldData>
        {site.result.state === "ready" ? <RaiseBlocker onSaved={blockers.refresh} /> : null}
      </section>
    </>
  );
}

export function FieldUpdateDetail({ id }: { id: string }) {
  const load = useCallback(() => getUpdate(id), [id]);
  const update = useFieldResource(load);
  const site = useFieldResource(getToday);
  const ready = update.result.state === "ready" ? update.result.data.update : null;

  return (
    <>
      <FieldHeading title={ready?.periodLabel ?? "Update details"} subtitle={ready ? `Submitted ${fieldDate(ready.submittedAt)}` : undefined} back={{ href: "/field/alerts", label: "Alerts" }} />
      <FieldData resource={update}>
        {({ update }) => (
          <>
            <FieldCard className="space-y-2">
              <UpdateBadge update={update} />
              {update.reviewerComment ? <p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{update.reviewerComment}</p> : null}
              {update.notes ? <p className={cn("text-sm whitespace-pre-wrap [overflow-wrap:anywhere]", fieldMuted)}>{update.notes}</p> : null}
              {update.corrected ? null : (
                <FieldLink variant="outline" href={`/field/submit?correct=${encodeURIComponent(update.id)}`}>Correct update</FieldLink>
              )}
            </FieldCard>
            <FieldData resource={site}>
              {(data) => (
                <FieldCard className="space-y-3">
                  <h2 className="text-sm font-semibold">Reported progress</h2>
                  <dl className="space-y-2 text-sm">
                    {update.activities.map((row) => (
                      <div key={row.activityId} className="break-words">
                        <dt className="font-medium">{data.activities.find((activity) => activity.id === row.activityId)?.title ?? "Previous activity"}</dt>
                        <dd className={fieldMuted}>{FIELD_OUTCOME_LABELS[row.outcome]}{row.note ? ` · ${row.note}` : ""}</dd>
                      </div>
                    ))}
                    {update.values.map((row) => {
                      const kpi = data.kpis.find((kpi) => kpi.id === row.kpiId);
                      return (
                        <div key={row.kpiId} className="break-words">
                          <dt className="font-medium">{kpi?.name ?? "Previous indicator"}</dt>
                          <dd className={cn("tabular-nums", fieldMuted)}>{row.value} {kpi?.unit}</dd>
                        </div>
                      );
                    })}
                    {update.expenses.map((expense, index) => (
                      <div key={index} className="[overflow-wrap:anywhere]">
                        <dt className="font-medium">{expense.category}</dt>
                        <dd className={cn("tabular-nums", fieldMuted)}>
                          {Number(expense.amount).toLocaleString("en-IN", { style: "currency", currency: "INR" })}
                          {expense.note ? ` · ${expense.note}` : ""}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </FieldCard>
              )}
            </FieldData>
          </>
        )}
      </FieldData>
    </>
  );
}
