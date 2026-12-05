"use client";

import { AlertTriangle } from "lucide-react";
import { findBaseline, isLowerValue, type SubmissionFormContext } from "@nirman/shared";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { valueKey, type ValueDraft } from "@/lib/submission-form";
import { LabelledField } from "./labelled-field";

interface ValueFieldsProps {
  context: SubmissionFormContext;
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
      <p className="text-sm text-slate-500">Leave a box empty if there is nothing to report for it.</p>
      {context.kpis.length === 0 ? <p className="text-sm text-slate-600">This project has no KPIs yet.</p> : null}
      {context.kpis.map((kpi) => (
        <fieldset key={kpi.id} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <legend className="px-1.5 text-sm font-semibold text-slate-900">
            {kpi.name} ({kpi.unit})
          </legend>
          <p className="text-xs text-slate-500">
            {kpi.aggregation === "CUMULATIVE" ? "Enter the total so far." : "Enter the amount for this period only."}
          </p>
          <div className={places.length > 1 ? "grid gap-4 sm:grid-cols-2" : "space-y-3"}>
            {places.map((site) => {
              const key = valueKey(kpi.id, site?.id ?? null);
              const draft = values[key] ?? { value: "", reason: "" };
              const baseline = findBaseline(context.baselines, kpi.id, site?.id ?? null);
              const lower = baseline !== null && isLowerValue(draft.value, baseline);
              const label = site ? site.name : "Value";
              return (
                <div key={key} className="space-y-2">
                  <LabelledField
                    id={`value-${key}`}
                    label={label}
                    error={errors[`value:${key}`]}
                    hint={baseline === null ? undefined : `Last approved: ${baseline}`}
                  >
                    {(props) => (
                      <Input
                        {...props}
                        inputMode="decimal"
                        aria-label={`${kpi.name}, ${label}`}
                        value={draft.value}
                        onChange={(event) => onChange(key, { ...draft, value: event.target.value })}
                      />
                    )}
                  </LabelledField>
                  {lower || errors[`reason:${key}`] ? (
                    <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3">
                      <p role="alert" className="flex items-start gap-2 text-xs font-medium text-amber-900">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                        <span>Warning: this is lower than the last approved value. Please explain why.</span>
                      </p>
                      <LabelledField id={`reason-${key}`} label="Why is it lower?" error={errors[`reason:${key}`]}>
                        {(props) => (
                          <Textarea
                            {...props}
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
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {errors.values}
        </p>
      ) : null}
    </div>
  );
}
