"use client";

import {
  ACTIVITY_STATE_LABELS,
  findBaseline,
  formatDate,
  type SubmissionFormContext,
} from "@nirman/shared";
import { Button } from "@/components/ui/button";
import {
  formatBaselineDelta,
  valueKey,
  type SubmissionDraft,
  type SubmissionStep,
} from "@/lib/submission-form";

interface SubmissionSummaryProps {
  context: SubmissionFormContext;
  draft: SubmissionDraft;
  onEditStep: (step: SubmissionStep) => void;
  saving?: boolean;
}

function SummarySection({
  title,
  editLabel,
  onEdit,
  children,
}: {
  title: string;
  editLabel: string;
  onEdit: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-foreground">{title}</h4>
        <Button type="button" variant="outline" size="sm" onClick={onEdit} aria-label={editLabel}>
          Edit
        </Button>
      </div>
      <div className="text-sm text-muted-foreground">{children}</div>
    </div>
  );
}

/** Readable Step 5 summary of all entered fields with Edit links back to each step. */
export function SubmissionSummary({ context, draft, onEditStep, saving = false }: SubmissionSummaryProps) {
  const places = context.sites.length > 0 ? context.sites : [null];
  const enteredValues = context.kpis.flatMap((kpi) =>
    places.flatMap((site) => {
      const key = valueKey(kpi.id, site?.id ?? null);
      const entry = draft.values[key];
      if (!entry || entry.value.trim() === "") return [];
      const baseline = findBaseline(context.baselines, kpi.id, site?.id ?? null);
      const change = formatBaselineDelta(entry.value, baseline);
      return [
        {
          key,
          label: site ? `${kpi.name}, ${site.name}` : kpi.name,
          value: `${entry.value} ${kpi.unit}`,
          change: change?.label ?? null,
          reason: entry.reason.trim(),
        },
      ];
    })
  );

  const enteredActivities = context.activities.flatMap((activity) => {
    const entry = draft.activities[activity.id];
    if (!entry || entry.state === "") return [];
    return [
      {
        id: activity.id,
        title: activity.siteName ? `${activity.title} (${activity.siteName})` : activity.title,
        state: ACTIVITY_STATE_LABELS[entry.state],
        note: entry.note.trim(),
      },
    ];
  });

  return (
    <fieldset disabled={saving} className="min-w-0 space-y-3">
      <legend className="sr-only">Review your update</legend>
      <SummarySection title="Reporting period" editLabel="Edit reporting period" onEdit={() => onEditStep(1)}>
        <p className="font-medium text-foreground">
          {draft.periodStart && draft.periodEnd
            ? `${formatDate(draft.periodStart)} to ${formatDate(draft.periodEnd)}`
            : "Not set"}
        </p>
      </SummarySection>

      <SummarySection title="KPI values" editLabel="Edit KPI values" onEdit={() => onEditStep(2)}>
        {enteredValues.length === 0 ? (
          <p className="text-muted-foreground">No KPI values entered.</p>
        ) : (
          <ul className="divide-y divide-border">
            {enteredValues.map((row) => (
              <li key={row.key} className="space-y-1 py-2 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span>{row.label}</span>
                  <span className="font-semibold tabular-nums text-foreground">{row.value}</span>
                </div>
                {row.change ? <p className="text-xs text-muted-foreground tabular-nums">{row.change}</p> : null}
                {row.reason ? <p className="text-xs text-warning-text">Explanation: {row.reason}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </SummarySection>

      <SummarySection title="Activities" editLabel="Edit activities" onEdit={() => onEditStep(3)}>
        {enteredActivities.length === 0 ? (
          <p className="text-muted-foreground">No activity updates.</p>
        ) : (
          <ul className="divide-y divide-border">
            {enteredActivities.map((row) => (
              <li key={row.id} className="py-2 first:pt-0 last:pb-0">
                <p>
                  <span className="font-medium text-foreground">{row.title}</span>: {row.state}
                </p>
                {row.note ? <p className="text-xs text-muted-foreground">{row.note}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </SummarySection>

      <SummarySection title="Notes and photos" editLabel="Edit notes and photos" onEdit={() => onEditStep(4)}>
        <div className="space-y-2">
          <p className="whitespace-pre-wrap break-words">
            {draft.notes.trim() ? draft.notes : <span className="text-muted-foreground">No notes.</span>}
          </p>
          {draft.photos.length === 0 ? (
            <p className="text-muted-foreground">No photos.</p>
          ) : (
            <ul className="space-y-1 text-xs text-muted-foreground">
              {draft.photos.map((photo) => (
                <li key={photo.key} className="break-all">
                  {photo.file.name} ({photo.consent ? "Consent given for reports" : "No consent for reports"})
                </li>
              ))}
            </ul>
          )}
        </div>
      </SummarySection>

      <p className="rounded-lg border border-border bg-muted px-3.5 py-2.5 text-sm text-muted-foreground">
        A submission cannot be edited afterwards. You can send a correction.
      </p>
    </fieldset>
  );
}
