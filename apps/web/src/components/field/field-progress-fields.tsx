"use client";

import { Minus, Plus, Trash2 } from "lucide-react";
import { useId } from "react";
import {
  FIELD_OUTCOMES, FIELD_OUTCOME_LABELS, isLowerValue, type FieldActivity,
  type FieldKpi, type FieldToday,
} from "@nirman/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { changeKpiValue, type FieldDraft } from "./field-draft";
import { FieldCard, fieldControl, fieldMuted, fieldOutline } from "./field-ui";

export function KpiField({ kpi, row, onChange }: {
  kpi: FieldKpi;
  row?: FieldDraft["values"][number];
  onChange: (row: FieldDraft["values"][number]) => void;
}) {
  const id = useId();
  const value = row?.value ?? "";
  const decrease = kpi.lastVerified !== null && isLowerValue(value, kpi.lastVerified);
  const cumulative = kpi.aggregation === "CUMULATIVE";
  const startingValue = cumulative ? kpi.lastVerified : null;

  function setValue(value: string) {
    onChange({ kpiId: kpi.id, value, decreaseReason: row?.decreaseReason });
  }

  return (
    <FieldCard className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <Label htmlFor={id} className="min-w-0 text-sm [overflow-wrap:anywhere]">{kpi.name}</Label>
        <span className="text-xs font-medium text-[#126967]">{cumulative ? "Cumulative" : "Incremental"}</span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p id={`${id}-previous`} className={cn("text-[13px] tabular-nums [overflow-wrap:anywhere]", fieldMuted)}>
          {kpi.lastVerified === null ? kpi.unit : `Last checked: ${kpi.lastVerified} ${kpi.unit}`}
        </p>
        <div className="grid w-full max-w-44 grid-cols-[44px_minmax(0,1fr)_44px] gap-1">
          <Button type="button" variant="outline" size="icon" className={cn(fieldOutline, "size-11 px-0")} aria-label={`Decrease ${kpi.name}`}
            onClick={() => setValue(changeKpiValue(value, -1, startingValue))}><Minus aria-hidden="true" /></Button>
          <Input id={id} className={cn(fieldControl, "min-w-0 px-1 text-center tabular-nums")} inputMode="decimal" maxLength={17}
            aria-describedby={`${id}-previous`} value={value} onChange={(event) => setValue(event.target.value)} />
          <Button type="button" variant="outline" size="icon" className={cn(fieldOutline, "size-11 px-0")} aria-label={`Increase ${kpi.name}`}
            onClick={() => setValue(changeKpiValue(value, 1, startingValue))}><Plus aria-hidden="true" /></Button>
        </div>
      </div>
      {decrease ? (
        <div className="space-y-1">
          <Label htmlFor={`${id}-reason`}>Why is the number lower?</Label>
          <Textarea id={`${id}-reason`} className={fieldControl} maxLength={500} value={row?.decreaseReason ?? ""}
            onChange={(event) => onChange({ kpiId: kpi.id, value, decreaseReason: event.target.value })} />
        </div>
      ) : null}
    </FieldCard>
  );
}

export function ActivityField({ activity, row, onChange }: {
  activity: FieldActivity;
  row?: FieldDraft["activities"][number];
  onChange: (row: FieldDraft["activities"][number] | null) => void;
}) {
  const id = useId();

  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="[overflow-wrap:anywhere]">{activity.title}</Label>
      <NativeSelect id={id} className={fieldControl} value={row?.outcome ?? ""} onChange={(event) => {
        const value = event.target.value;
        const outcome = FIELD_OUTCOMES.find((outcome) => outcome === value);
        onChange(outcome ? { activityId: activity.id, outcome, note: row?.note } : null);
      }}>
        <option value="">Leave out of this update</option>
        {FIELD_OUTCOMES.map((outcome) => <option key={outcome} value={outcome}>{FIELD_OUTCOME_LABELS[outcome]}</option>)}
      </NativeSelect>
      {row ? (
        <>
          <Label htmlFor={`${id}-note`}>Activity note{row.outcome === "done" ? " (optional)" : ""}</Label>
          <Textarea id={`${id}-note`} className={fieldControl} maxLength={1000}
            value={row.note ?? ""} onChange={(event) => onChange({ ...row, note: event.target.value })} />
        </>
      ) : null}
    </div>
  );
}

export function ExpenseFields({ expenses, categories, onChange }: {
  expenses: FieldDraft["expenses"];
  categories: FieldToday["expenseCategories"];
  onChange: (expenses: FieldDraft["expenses"]) => void;
}) {
  const id = useId();

  function setRow(index: number, fields: Partial<FieldDraft["expenses"][number]>) {
    onChange(expenses.map((row, rowIndex) => rowIndex === index ? { ...row, ...fields } : row));
  }

  if (!expenses.length && !categories.length) return null;
  return (
    <FieldCard className="space-y-2">
      <details open={expenses.length ? true : undefined} className="space-y-2">
        <summary className="flex min-h-11 cursor-pointer items-center rounded text-sm font-semibold">Spending (optional)</summary>
        {expenses.map((expense, index) => {
          const prefix = `${id}-${index}`;
          return (
            <fieldset className="space-y-2 rounded-lg border border-[#d5d3c9] p-2" key={index}>
              <legend className="px-1 text-xs font-medium">Expense {index + 1}</legend>
              <Label htmlFor={`${prefix}-amount`}>Amount in rupees</Label>
              <Input id={`${prefix}-amount`} inputMode="decimal" className={fieldControl} value={expense.amount}
                onChange={(event) => setRow(index, { amount: event.target.value })} />
              <Label htmlFor={`${prefix}-category`}>Category</Label>
              <NativeSelect id={`${prefix}-category`} className={fieldControl} value={expense.category}
                onChange={(event) => setRow(index, { category: event.target.value })}>
                <option value="">Choose what the money was for</option>
                {expense.category && !categories.some((category) => category === expense.category)
                  ? <option value={expense.category} disabled>{expense.category} (archived)</option> : null}
                {categories.map((category) => <option key={category} value={category}>{category}</option>)}
              </NativeSelect>
              <Label htmlFor={`${prefix}-note`}>Spending note (optional)</Label>
              <Input id={`${prefix}-note`} className={fieldControl} value={expense.note ?? ""} maxLength={300}
                onChange={(event) => setRow(index, { note: event.target.value })} />
              <Button type="button" variant="ghost" className="min-h-11" onClick={() => onChange(expenses.filter((_, rowIndex) => index !== rowIndex))}>
                <Trash2 aria-hidden="true" /> Remove expense
              </Button>
            </fieldset>
          );
        })}
        <Button type="button" variant="outline" className={fieldOutline} disabled={!categories.length || expenses.length >= 50}
          onClick={() => onChange([...expenses, { amount: "", category: "" }])}>Add expense</Button>
      </details>
    </FieldCard>
  );
}

