"use client";

import { findBaseline, isLowerValue } from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatBaselineDelta, valueKey, type ValueDraft } from "@/lib/submission-form";
import { cn } from "@/lib/utils";
import type { ReportingFormContext } from "./reporting-context";
import { LabelledField } from "./labelled-field";

interface ValueFieldsProps {
  context: ReportingFormContext;
  values: Record<string, ValueDraft>;
  errors: Record<string, string>;
  onChange: (key: string, draft: ValueDraft) => void;
  hideHeading?: boolean;
}

/** One number per KPI, or per KPI and site when the project has sites. */
export function ValueFields({ context, values, errors, onChange, hideHeading = false }: ValueFieldsProps) {
  const places = context.sites.length > 0 ? context.sites : [null];
  return (
    <div className="space-y-4">
      {hideHeading ? null : <h3 className="text-base font-semibold text-slate-900">KPI values</h3>}
      <p className="text-sm text-slate-600">Leave a box empty if there is nothing to report for it.</p>
      {context.kpis.length === 0 ? <p className="text-sm text-slate-600">This project has no KPIs yet.</p> : null}
      {context.kpis.map((kpi) => (
        <fieldset key={kpi.id} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <legend className="px-1.5 text-sm font-semibold text-slate-900">
            {kpi.name} ({kpi.unit})
          </legend>
          <p className="text-xs text-slate-600">
            {kpi.aggregation === "CUMULATIVE"
              ? "Enter the total so far, including earlier periods. After approval, this becomes the new total for this site."
              : "Enter only what happened during this period. Once approved, this amount is added to earlier periods."}
          </p>
          <div className={places.length > 1 ? "grid gap-4 sm:grid-cols-2" : "space-y-3"}>
            {places.map((site) => {
              const key = valueKey(kpi.id, site?.id ?? null);
              const draft = values[key] ?? { value: "", reason: "" };
              const baseline = findBaseline(context.baselines, kpi.id, site?.id ?? null);
              const latest = findBaseline(context.latestApprovedValues, kpi.id, site?.id ?? null);
              const change = formatBaselineDelta(draft.value, baseline);
              const lower = baseline !== null && isLowerValue(draft.value, baseline);
              const label = site ? site.name : "Value";
              return (
                <div key={key} className="space-y-2">
                  <LabelledField
                    id={`value-${key}`}
                    label={label}
                    error={errors[`value:${key}`]}
                    hint={latest === null ? "No approved value yet." : `Last approved: ${latest} ${kpi.unit}`}
                  >
                    {(props) => (
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <Input
                          {...props}
                          inputMode="decimal"
                          aria-label={`${kpi.name}, ${label}`}
                          value={draft.value}
                          className="sm:max-w-44"
                          onChange={(event) => onChange(key, { ...draft, value: event.target.value })}
                        />
                        {change ? (
                          <span
                            className={cn(
                              "inline-flex w-fit items-center rounded-md px-2 py-1 text-xs font-medium tabular-nums",
                              change.delta > 0
                                ? "bg-emerald-50 text-emerald-700"
                                : change.delta < 0
                                  ? "bg-amber-50 text-amber-800"
                                  : "bg-slate-100 text-slate-700"
                            )}
                          >
                            {change.label}
                          </span>
                        ) : null}
                      </div>
                    )}
                  </LabelledField>
                  {lower || errors[`reason:${key}`] ? (
                    <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/40 p-3">
                      <Alert variant="warning" role="alert">
                        Warning: this is lower than the last approved value. Please explain why.
                      </Alert>
                      <LabelledField id={`reason-${key}`} label="Why is it lower?" error={errors[`reason:${key}`]}>
                        {(props) => (
                          <Textarea
                            {...props}
                            required
                            maxLength={500}
                            value={draft.reason}
                            onChange={(event) => onChange(key, { ...draft, reason: event.target.value })}
                          />
                        )}
                      </LabelledField>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </fieldset>
      ))}
      {errors.values ? (
        <Alert variant="error" role="alert">
          {errors.values}
        </Alert>
      ) : null}
    </div>
  );
}
