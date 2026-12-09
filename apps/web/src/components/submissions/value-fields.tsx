"use client";

import { findBaseline, isLowerValue, type SubmissionFormContext } from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatBaselineDelta, valueKey, type ValueDraft } from "@/lib/submission-form";
import { cn } from "@/lib/utils";
import { LabelledField } from "./labelled-field";
import type { OperationsFormOptions } from "./operations-form";

interface ValueFieldsProps {
  context: SubmissionFormContext;
  values: Record<string, ValueDraft>;
  errors: Record<string, string>;
  onChange: (key: string, draft: ValueDraft) => void;
  hideHeading?: boolean;
  operations?: OperationsFormOptions;
}

/** One number per KPI, or per KPI and site when the project has sites. */
export function ValueFields({ context, values, errors, onChange, hideHeading = false, operations }: ValueFieldsProps) {
  const places = context.sites.length > 0 ? context.sites : [null];
  return (
    <div className="space-y-4">
      {hideHeading ? null : <h3 className="text-base font-semibold text-foreground">KPI values</h3>}
      <p className="text-sm text-muted-foreground">Leave a box empty if there is nothing to report for it.</p>
      {context.kpis.length === 0 ? <p className="text-sm text-muted-foreground">This project has no KPIs yet.</p> : null}
      {context.kpis.map((kpi) => (
        <fieldset key={kpi.id} className="min-w-0 space-y-3 rounded-xl border border-border bg-card p-4">
          <legend className="max-w-full break-words px-1.5 text-sm font-semibold text-foreground">
            {kpi.name} ({kpi.unit})
          </legend>
          {operations ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums">
              <Badge variant={kpi.aggregation === "CUMULATIVE" ? "success" : "info"}>
                {kpi.aggregation === "CUMULATIVE" ? "Cumulative total" : "Incremental"}
              </Badge>
              {operations.approvedTotals[kpi.id] !== undefined ? (
                <span>Approved to date · {operations.approvedTotals[kpi.id]} {kpi.unit}</span>
              ) : null}
              {operations.targets[kpi.id] != null ? (
                <span>Final target · {operations.targets[kpi.id]} {kpi.unit}</span>
              ) : null}
            </div>
          ) : null}
          <p className="text-xs text-muted-foreground">
            {kpi.aggregation === "CUMULATIVE" ? "Enter the total so far." : "Enter the amount for this period only."}
          </p>
          <div className={places.length > 1 ? "grid gap-4 sm:grid-cols-2" : "space-y-3"}>
            {places.map((site) => {
              const key = valueKey(kpi.id, site?.id ?? null);
              const draft = values[key] ?? { value: "", reason: "" };
              const baseline = findBaseline(context.baselines, kpi.id, site?.id ?? null);
              const change = formatBaselineDelta(draft.value, baseline);
              const lower = baseline !== null && isLowerValue(draft.value, baseline);
              const label = site?.name ?? (operations ? (kpi.aggregation === "CUMULATIVE" ? "New cumulative total" : "Added this period") : "Value");
              return (
                <div key={key} className="space-y-2">
                  <LabelledField
                    id={`value-${key}`}
                    label={label}
                    error={errors[`value:${key}`]}
                    hint={baseline !== null ? `Last approved: ${baseline}` : operations && kpi.aggregation === "CUMULATIVE" ? "No previous approved value." : undefined}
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
                                ? "bg-success-muted text-success"
                                : change.delta < 0
                                  ? "bg-warning-muted text-warning-text"
                                  : "bg-muted text-muted-foreground"
                            )}
                          >
                            {change.label}
                          </span>
                        ) : null}
                      </div>
                    )}
                  </LabelledField>
                  {lower || errors[`reason:${key}`] ? (
                    <div className="space-y-2 rounded-lg border border-warning-text bg-warning-muted p-3">
                      <Alert variant="warning" role="alert">
                        Warning: this is lower than the last approved value. Please explain why.
                      </Alert>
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
        <Alert variant="error" role="alert">
          {errors.values}
        </Alert>
      ) : null}
    </div>
  );
}
