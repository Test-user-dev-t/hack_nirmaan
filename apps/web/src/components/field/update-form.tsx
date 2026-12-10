"use client";

import { ArrowLeft, ArrowRight, Send, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  FIELD_OUTCOME_LABELS, FIELD_OUTCOMES, MAX_EVIDENCE_PHOTOS, findBaseline, isLowerValue, periodLabel,
  type FieldToday,
} from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { PhotoPicker } from "./photo-picker";
import { updateIssue, updateSteps, type UpdateDraft } from "./update-draft";
import type { FieldDraftController } from "./use-update-draft";

const touchInput = "mt-1.5 min-h-12 text-base";
type EditDraft = (patch: Partial<UpdateDraft>) => void;

export function UpdateForm({ today, draft, controller, onClose }: {
  today: FieldToday;
  draft: UpdateDraft;
  controller: FieldDraftController;
  onClose: () => void;
}) {
  const { edit, online, sendError, submitting, photos } = controller;
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const step = draft.step;
  const lastStep = step === updateSteps.length - 1;

  useEffect(() => {
    heading.current?.focus();
  }, [step]);

  function goTo(next: number) {
    setError(null);
    edit({ step: next });
  }

  function advance(event: React.FormEvent) {
    event.preventDefault();
    if (submitting || draft.capturedAt) return;
    const problem = updateIssue(draft, today, step);
    if (problem) {
      edit({ step: problem.step });
      setError(problem.message);
      return;
    }
    if (!lastStep) goTo(step + 1);
    else controller.send();
  }

  return (
    <section aria-labelledby="update-step">
      <div className="mb-3 flex justify-between gap-2">
        <Button type="button" variant="ghost" className="min-h-11 px-2" onClick={onClose}>
          <ArrowLeft aria-hidden="true" /> Back to today
        </Button>
        {!draft.capturedAt ? <DiscardDraft onDiscard={() => { controller.discard(); onClose(); }} /> : null}
      </div>
      {draft.correction ? (
        <Alert variant="warning" title={`Changes asked for · ${draft.correction.periodLabel}`} className="mb-4">
          {draft.correction.reviewerComment ?? "Review your update, make the changes and send it again."}
        </Alert>
      ) : null}
      <Card>
        <CardHeader>
          <p className="text-sm font-medium text-slate-600">Step {step + 1} of {updateSteps.length}</p>
          <h2 ref={heading} tabIndex={-1} id="update-step" className="text-xl font-semibold focus:outline-none">{updateSteps[step]}</h2>
          <progress max={updateSteps.length} value={step + 1} aria-label="Update steps completed"
            className="mt-2 h-2 w-full accent-indigo-600" />
        </CardHeader>
        <CardContent>
          <form onSubmit={advance} className="space-y-5">
            {error ? <Alert variant="error" role="alert">{error}</Alert> : null}
            {sendError && !draft.capturedAt ? <Alert variant="error" role="alert">{sendError}</Alert> : null}
            {step === 0 ? <Numbers today={today} draft={draft} edit={edit} /> : null}
            {step === 1 ? <Activities today={today} draft={draft} edit={edit} /> : null}
            {step === 2 ? <NotesAndSpending today={today} draft={draft} edit={edit} /> : null}
            {step === 3 ? (
              <>
                <p className="text-sm text-slate-600">
                  {draft.correction ? "Add any photos you want to send with this correction. Earlier photos stay with the original update. " : null}
                  Keep names and contact details out of photos. Only turn on report consent if everyone pictured agreed to the photo being shared.
                </p>
                <PhotoPicker photos={draft.photos} limit={MAX_EVIDENCE_PHOTOS} status={photos.status} online={online}
                  onChange={(items) => edit({ photos: items })}
                  onUpload={(photo) => { void photos.upload(photo).catch(() => {}); }} />
              </>
            ) : null}
            {lastStep ? <Review today={today} draft={draft} editStep={goTo} /> : null}
            {!draft.capturedAt ? (
              <div className="flex gap-2 border-t border-slate-200 pt-4">
                {step > 0 ? <Button type="button" variant="outline" className="min-h-12" onClick={() => goTo(step - 1)}>Back</Button> : null}
                <Button type="submit" className="min-h-12 flex-1" loading={submitting}>
                  {lastStep ? online ? (draft.correction ? "Send correction" : "Send update") : "Send when online" : "Continue"}
                  {lastStep ? <Send aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}
                </Button>
              </div>
            ) : null}
          </form>
        </CardContent>
      </Card>
    </section>
  );
}

function DiscardDraft({ onDiscard }: { onDiscard: () => void }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="ghost" className="min-h-11 px-2">
          <Trash2 aria-hidden="true" /> Discard draft
        </Button>
      </DialogTrigger>
      <DialogContent title="Discard this draft?" description="The information and photos saved in this draft will be removed from this phone."
        footer={<>
          <DialogClose asChild><Button type="button" variant="outline" className="min-h-11">Keep draft</Button></DialogClose>
          <DialogClose asChild><Button type="button" variant="destructive" className="min-h-11" onClick={onDiscard}>Discard draft</Button></DialogClose>
        </>}>
        <p className="text-sm text-slate-600">You can start a new update at any time.</p>
      </DialogContent>
    </Dialog>
  );
}

function Numbers({ today, draft, edit }: { today: FieldToday; draft: UpdateDraft; edit: EditDraft }) {
  const monthValue = `${draft.periodStart}|${draft.periodEnd}`;
  const months = today.months.some((month) => month.start === draft.periodStart && month.end === draft.periodEnd)
    ? today.months : [...today.months, { start: draft.periodStart, end: draft.periodEnd, label: periodLabel(draft.periodStart) }];
  return (
    <>
      <div>
        <Label htmlFor="field-month">Month</Label>
        <NativeSelect id="field-month" className={touchInput} value={monthValue} disabled={Boolean(draft.correction)}
          onChange={(event) => {
            const [periodStart, periodEnd] = event.target.value.split("|");
            if (periodStart && periodEnd) edit({ periodStart, periodEnd });
          }}>
          {months.map((month) => <option key={month.start} value={`${month.start}|${month.end}`}>{month.label}</option>)}
        </NativeSelect>
      </div>
      {today.kpis.length === 0 ? <p className="text-sm text-slate-600">There are no figures to enter for this site.</p> : null}
      {today.kpis.map((kpi) => {
        const value = draft.values[kpi.id] ?? "";
        const baseline = findBaseline(today.baselines, kpi.id, today.site.id);
        const lower = baseline !== null && value.trim() !== "" && isLowerValue(value.trim(), baseline);
        return (
          <div key={kpi.id} className="space-y-2">
            <div>
              <Label htmlFor={`count-${kpi.id}`}>{kpi.name} ({kpi.unit})</Label>
              <Input id={`count-${kpi.id}`} inputMode="decimal" className={touchInput} value={value}
                aria-describedby={`approved-${kpi.id}`} onChange={(event) => edit({ values: { ...draft.values, [kpi.id]: event.target.value } })} />
              <p id={`approved-${kpi.id}`} className="mt-1 text-sm text-slate-600">
                {kpi.lastVerified === null ? "No approved value yet" : `Last approved: ${kpi.lastVerified} ${kpi.unit}`}
              </p>
            </div>
            {lower ? (
              <div>
                <Label htmlFor={`decrease-${kpi.id}`}>Why is this lower? (required)</Label>
                <Input id={`decrease-${kpi.id}`} maxLength={500} className={touchInput} value={draft.decreaseReasons[kpi.id] ?? ""}
                  onChange={(event) => edit({ decreaseReasons: { ...draft.decreaseReasons, [kpi.id]: event.target.value } })} />
              </div>
            ) : null}
          </div>
        );
      })}
    </>
  );
}

function Activities({ today, draft, edit }: { today: FieldToday; draft: UpdateDraft; edit: EditDraft }) {
  if (!today.activities.length) return <p className="text-sm text-slate-600">There are no activities to report for this site.</p>;
  return (
    <>
      <p className="text-sm text-slate-600">Choose a status for the activities you’re reporting this month.</p>
      {today.activities.map(({ id, title, outcome }) => {
        const row = draft.activities[id];
        return (
          <fieldset key={id} className="space-y-2 rounded-lg border border-slate-200 px-3 pb-3">
            <legend className="px-1 text-sm font-medium">{title}</legend>
            {outcome ? <p className="text-sm text-slate-600">Last reported: {FIELD_OUTCOME_LABELS[outcome]}</p> : null}
            <div className="grid grid-cols-3 gap-2">
              {FIELD_OUTCOMES.map((option) => (
                <label key={option}
                  className="flex min-h-12 cursor-pointer items-center justify-center rounded-lg border border-slate-300 px-1 text-center text-xs font-medium text-slate-900 focus-within:ring-2 focus-within:ring-indigo-600 has-checked:border-indigo-600 has-checked:bg-indigo-50 has-checked:text-indigo-800 sm:text-sm">
                  <input type="radio" name={`activity-${id}`} value={option} className="sr-only"
                    checked={row?.outcome === option}
                    onChange={() => edit({ activities: { ...draft.activities, [id]: { outcome: option, note: row?.note ?? "" } } })} />
                  {FIELD_OUTCOME_LABELS[option]}
                </label>
              ))}
            </div>
            {row && row.outcome !== "done" ? (
              <div>
                <Label htmlFor={`activity-note-${id}`}>What happened? (required)</Label>
                <Input id={`activity-note-${id}`} className={touchInput} value={row.note} maxLength={1000}
                  onChange={(event) => edit({ activities: { ...draft.activities, [id]: { ...row, note: event.target.value } } })} />
              </div>
            ) : null}
          </fieldset>
        );
      })}
    </>
  );
}

function NotesAndSpending({ today, draft, edit }: { today: FieldToday; draft: UpdateDraft; edit: EditDraft }) {
  function changeExpense(index: number, patch: Partial<UpdateDraft["expenses"][number]>) {
    edit({ expenses: draft.expenses.map((expense, position) => position === index ? { ...expense, ...patch } : expense) });
  }
  return (
    <>
      <div>
        <Label htmlFor="field-notes">Notes (optional)</Label>
        <Textarea id="field-notes" className={touchInput} value={draft.notes} maxLength={4000} rows={4}
          aria-describedby="field-notes-help" onChange={(event) => edit({ notes: event.target.value })} />
        <p id="field-notes-help" className="mt-1 text-sm text-slate-600">Leave out people’s names, contact details and other personal information.</p>
      </div>
      {draft.expenses.map((expense, index) => (
        <fieldset key={index} className="space-y-3 rounded-lg border border-slate-200 px-3 pb-3">
          <legend className="px-1 text-sm font-medium">Spending {index + 1}</legend>
          <div>
            <Label htmlFor={`amount-${index}`}>Amount (INR)</Label>
            <Input id={`amount-${index}`} inputMode="decimal" className={touchInput} value={expense.amount}
              onChange={(event) => changeExpense(index, { amount: event.target.value })} />
          </div>
          <div>
            <Label htmlFor={`category-${index}`}>Expense category</Label>
            <NativeSelect id={`category-${index}`} className={touchInput} value={expense.category}
              onChange={(event) => changeExpense(index, { category: event.target.value })}>
              <option value="">Choose a category</option>
              {today.expenseCategories.map((category) => <option key={category} value={category}>{category}</option>)}
              {expense.category && !today.expenseCategories.some((category) => category === expense.category) ?
                <option value={expense.category} disabled>{expense.category} (choose another)</option> : null}
            </NativeSelect>
          </div>
          <div>
            <Label htmlFor={`spend-note-${index}`}>What was it for? (optional)</Label>
            <Input id={`spend-note-${index}`} className={touchInput} value={expense.note} maxLength={300}
              onChange={(event) => changeExpense(index, { note: event.target.value })} />
          </div>
          <Button type="button" variant="ghost" className="min-h-11" aria-label={`Remove spending ${index + 1}`}
            onClick={() => edit({ expenses: draft.expenses.filter((_, position) => position !== index) })}>
            <Trash2 aria-hidden="true" /> Remove spending
          </Button>
        </fieldset>
      ))}
      {today.expenseCategories.length && draft.expenses.length < 50 ? (
        <Button type="button" variant="outline" className="min-h-11" onClick={() =>
          edit({ expenses: [...draft.expenses, { amount: "", category: "", note: "" }] })}>Add spending</Button>
      ) : null}
    </>
  );
}

function Review({ today, draft, editStep }: { today: FieldToday; draft: UpdateDraft; editStep: (step: number) => void }) {
  const numbers = today.kpis.filter(({ id }) => draft.values[id]?.trim());
  const activities = today.activities.filter(({ id }) => draft.activities[id]);
  return (
    <div className="divide-y divide-slate-200 text-sm">
      <CardDescription className="pb-3">{today.site.name} · {periodLabel(draft.periodStart)}</CardDescription>
      <ReviewSection title="People reached" editable={!draft.capturedAt} onEdit={() => editStep(0)}>
        {numbers.length ? <dl className="space-y-1">
          {numbers.map(({ id, name, unit }) => <div key={id} className="flex justify-between gap-2">
            <dt>{name}</dt><dd className="shrink-0 font-medium">{draft.values[id]} {unit}</dd>
          </div>)}
        </dl> : <p>No figures entered.</p>}
      </ReviewSection>
      <ReviewSection title="Activities" editable={!draft.capturedAt} onEdit={() => editStep(1)}>
        {activities.length ? <ul className="space-y-1">{activities.map(({ id, title }) => (
          <li key={id}>{title} · {FIELD_OUTCOME_LABELS[draft.activities[id]!.outcome]}
            {draft.activities[id]!.note ? <p className="break-words">{draft.activities[id]!.note}</p> : null}</li>
        ))}</ul> : <p>No statuses entered.</p>}
      </ReviewSection>
      <ReviewSection title="Notes and spending" editable={!draft.capturedAt} onEdit={() => editStep(2)}>
        <p className="whitespace-pre-wrap break-words">{draft.notes.trim() || "No notes added."}</p>
        {draft.expenses.length ? <ul className="mt-1 space-y-1">{draft.expenses.map((expense, index) =>
          <li key={index} className="break-words">₹{expense.amount} · {expense.category}{expense.note ? ` · ${expense.note}` : ""}</li>)}</ul> : null}
      </ReviewSection>
      <ReviewSection title="Photos" editable={!draft.capturedAt} onEdit={() => editStep(3)}>
        {draft.photos.length ? <ul className="space-y-1">{draft.photos.map((photo) => (
          <li className="break-all" key={photo.id}>{photo.file.name} · {photo.consentForReports ? "Report consent given" : "Private to staff"}</li>
        ))}</ul> : <p>No photos added.</p>}
      </ReviewSection>
    </div>
  );
}

function ReviewSection({ title, editable, onEdit, children }: {
  title: string; editable: boolean; onEdit: () => void; children: React.ReactNode;
}) {
  return (
    <section className="py-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold">{title}</h3>
        {editable ? <Button type="button" variant="ghost" className="min-h-11" aria-label={`Edit ${title.toLowerCase()}`} onClick={onEdit}>Edit</Button> : null}
      </div>
      <div className="text-slate-700">{children}</div>
    </section>
  );
}
