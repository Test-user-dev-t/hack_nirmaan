"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  FREQUENCY_LABELS, KPI_AGGREGATION_LABELS, KPI_TYPE_LABELS, formatAmount, formatDate,
  type CreateProjectOptions, type ProgramTemplateDetail,
} from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { apiGet, apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { EMPTY_FORM_STATE } from "@/lib/form-state";
import { cn } from "@/lib/utils";
import { Field } from "./form-parts";
import {
  projectInput, saveProjectSetup, SETUP_STEPS, validateSetupStep,
  type IndicatorInput, type SetupDraft, type SetupFieldError, type SetupProgress,
} from "./project-setup";

const DETAILS = [
  ["Project information", "Enter the core project details and implementation dates."],
  ["Funding information", "Link the CSR partner’s grant and record its sanctioned allocation for this project."],
  ["Donor commitments", "Enter the targets and deadlines agreed with the CSR partner."],
  ["Milestones", "Break the project into dated checkpoints for Operations."],
  ["Impact indicators", "Choose how each committed target is measured and reported."],
  ["Ownership & digital handover", "Assign the Partnership and Operations managers who will take the project forward."],
] as const;

const FIELD_STEP: Record<string, number> = {
  code: 0, name: 0, description: 0, programTemplateId: 0, startDate: 0, endDate: 0,
  grantId: 1, fundingAmount: 1, kpiTargets: 2,
};

type WizardProps = CreateProjectOptions & { currentUserId: string; creatorAlwaysMember: boolean };

function DraftInput({ name, label, value, onChange, errors, type = "text", multiline = false, hint, decimal = false }: {
  name: string;
  label: string;
  value: string | undefined;
  onChange: (value: string) => void;
  errors: Record<string, string>;
  type?: string;
  multiline?: boolean;
  hint?: string;
  decimal?: boolean;
}) {
  return (
    <Field idPrefix="setup" name={name} label={label} state={{ ...EMPTY_FORM_STATE, fieldErrors: errors }} {...(hint ? { hint } : {})}>
      {(props) => multiline
        ? <Textarea {...props} value={value ?? ""} onChange={(event) => onChange(event.target.value)} />
        : <Input {...props} type={type} inputMode={decimal ? "decimal" : undefined} value={value ?? ""} onChange={(event) => onChange(event.target.value)} />}
    </Field>
  );
}

function DraftSelect<T extends string>({ name, label, value, onChange, choices, errors, placeholder }: {
  name: string;
  label: string;
  value: T;
  onChange: (value: T) => void;
  choices: { value: T; label: string }[];
  errors: Record<string, string>;
  placeholder?: string;
}) {
  return (
    <Field idPrefix="setup" name={name} label={label} state={{ ...EMPTY_FORM_STATE, fieldErrors: errors }}>
      {(props) => (
        <NativeSelect {...props} value={value} onChange={(event) => onChange(event.target.value as T)}>
          {placeholder ? <option value="">{placeholder}</option> : null}
          {choices.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </NativeSelect>
      )}
    </Field>
  );
}

function choices<T extends string>(labels: Record<T, string>) {
  return (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }));
}

function peopleOptions(users: CreateProjectOptions["users"]) {
  return users.map((person) => ({ value: person.id, label: `${person.name} · ${person.email}` }));
}

export function CreateProjectForm({ grants, users, programs, currentUserId, creatorAlwaysMember }: WizardProps) {
  const [step, setStep] = useState(0);
  const [furthest, setFurthest] = useState(0);
  const [draft, setDraft] = useState<SetupDraft>({
    info: { name: "", code: "", description: "", startDate: "", endDate: "" },
    funding: { grantId: "", fundingAmount: "" },
    milestones: [],
    indicators: [],
    templateId: "",
    templateTargets: {},
    partnershipId: currentUserId,
    opsId: "",
  });
  const [template, setTemplate] = useState<ProgramTemplateDetail | null>(null);
  const [templateError, setTemplateError] = useState("");
  const [templateRetry, setTemplateRetry] = useState(0);
  const [progress, setProgress] = useState<SetupProgress>({ projectId: null, milestones: {}, indicators: [] });
  const [saving, setSaving] = useState(false);
  const [fieldError, setFieldError] = useState<SetupFieldError>();
  const [problem, setProblem] = useState("");
  const [unconfirmed, setUnconfirmed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const busy = useRef(false);
  const savedProject = useRef(false);
  const focusStep = useRef(false);

  useEffect(() => {
    if (!draft.templateId) return;
    let current = true;
    void apiGet<ProgramTemplateDetail>(`/api/programs/${encodeURIComponent(draft.templateId)}`).then(
      (result) => { if (current) setTemplate(result); },
      (error: unknown) => {
        if (current) setTemplateError(error instanceof ApiRequestError && error.status === 403
          ? "You do not have access to this program template."
          : "Could not load the program template.");
      },
    );
    return () => { current = false; };
  }, [draft.templateId, templateRetry]);

  useEffect(() => {
    if (fieldError) {
      document.getElementById(`setup-${fieldError.field}`)?.focus();
    } else if (focusStep.current) {
      heading.current?.focus();
    }
    focusStep.current = false;
    if (problem) document.getElementById("setup-problem")?.focus();
  }, [step, fieldError, problem]);

  const ops = users.filter((user) => user.role === "ops");
  const partnership = users.filter((user) => user.role === "admin" || user.role === "partnership");
  const templateLoading = Boolean(draft.templateId && !template && !templateError);
  const fields = fieldError ? { [fieldError.field]: fieldError.message } : {};
  const projectSaved = Boolean(progress.projectId);
  const locked = saving || unconfirmed || (projectSaved && (step < 2 || step === 5));
  const [title, description] = DETAILS[step]!;

  function move(next: number) {
    setProblem("");
    setFieldError(undefined);
    focusStep.current = true;
    setStep(next);
  }

  function highlight(error: SetupFieldError) {
    setStep(error.step);
    setFieldError(error);
  }

  function updateIndicator(key: string, patch: Partial<IndicatorInput & { milestoneKey: string }>) {
    setDraft((value) => ({ ...value, indicators: value.indicators.map((item) => item.key === key ? { ...item, ...patch } : item) }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || unconfirmed || templateLoading || templateError) return;
    setProblem("");
    setFieldError(undefined);
    const first = step === 5 ? (projectSaved ? 2 : 0) : step;
    for (let index = first; index <= step; index++) {
      const invalid = validateSetupStep(draft, index);
      if (invalid) {
        highlight(invalid);
        return;
      }
      if (index === 2) {
        const chosen = new Set(template?.kpis.filter((item) => draft.templateTargets[item.id]?.targetValue.trim()).map((item) => item.name.trim().toLowerCase()));
        const duplicate = draft.indicators.find((item) => chosen.has(item.name.trim().toLowerCase()));
        if (duplicate) {
          highlight({ step: index, field: `${duplicate.key}.name`, message: "This name is already used by a selected template indicator." });
          return;
        }
      }
    }
    if (step < SETUP_STEPS.length - 1) {
      setFurthest(Math.max(furthest, step + 1));
      move(step + 1);
      return;
    }
    busy.current = true;
    setSaving(true);
    try {
      const id = await saveProjectSetup(draft, progress, apiPost<{ id: string }>, (saved) => {
        savedProject.current = Boolean(saved.projectId);
        setProgress(saved);
      });
      window.location.assign(`/projects/${encodeURIComponent(id)}`);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status < 500) {
        const field = Object.keys(error.fieldErrors)[0];
        const next = field ? FIELD_STEP[field] : undefined;
        // The child endpoints can also return fields such as "name". Keep retries on Handover.
        if (field && next !== undefined && !savedProject.current) {
          highlight({ step: next, field, message: error.fieldErrors[field] ?? error.message });
        } else {
          const details = Object.values(error.fieldErrors);
          setProblem(details.length ? details.join(" ") : error.message);
        }
      } else {
        setUnconfirmed(true);
        setProblem("The save could not be confirmed. Open the project to check what was saved.");
      }
      busy.current = false;
      setSaving(false);
    }
  }

  function selectTemplate(id: string) {
    setTemplate(null);
    setTemplateError("");
    setDraft((value) => ({ ...value, templateId: id, templateTargets: {} }));
  }

  function addCommitment() {
    const key = crypto.randomUUID();
    setDraft((value) => ({
      ...value, indicators: [...value.indicators, {
        key, name: "", unit: "", targetValue: "", deadline: value.info.endDate, milestoneKey: "",
        type: "OUTPUT", aggregation: "CUMULATIVE", frequency: "QUARTERLY",
      }],
    }));
  }

  return (
    <>
      <nav aria-label="Project setup steps">
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
          {SETUP_STEPS.map((label, index) => (
            <li key={label}>
              <Button type="button" variant="outline" aria-current={step === index ? "step" : undefined} disabled={index > furthest || saving || unconfirmed || (projectSaved && index < 2)} onClick={() => move(index)} className={cn("h-auto min-h-14 w-full justify-start whitespace-normal px-3 text-left", step === index && "border-ring bg-primary-muted text-primary disabled:opacity-100")}>
                {index < step ? <Check aria-hidden="true" /> : null}
                <span><span className="block text-xs text-muted-foreground">Step {index + 1}</span>{label}</span>
              </Button>
            </li>
          ))}
        </ol>
      </nav>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <h2 ref={heading} tabIndex={-1} className="text-base font-semibold leading-6">{title}</h2>
            <CardDescription>{description}</CardDescription>
          </CardHeader>
          <form onSubmit={submit} noValidate>
            <CardContent className="space-y-4">
              {problem ? (
                <Alert variant="error" role="alert" id="setup-problem" tabIndex={-1}>
                  {problem}
                  {unconfirmed && !progress.projectId ? <> <Link href="/projects" className="font-semibold underline">Check the project portfolio</Link></> : null}
                </Alert>
              ) : null}
              {fieldError && step === 2 && fieldError.field === "kpiTargets" ? <Alert variant="error" role="alert">{fieldError.message}</Alert> : null}
              {progress.projectId ? (
                <Alert>
                  The project and team are saved. {Object.keys(progress.milestones).length} of {draft.milestones.length} additional milestones and {progress.indicators.length} of {draft.indicators.length} additional indicators have been saved.
                  {" "}<Link href={`/projects/${encodeURIComponent(progress.projectId)}`} className="font-semibold underline">Open saved project</Link>
                </Alert>
              ) : null}
              <fieldset disabled={locked} className="min-w-0 space-y-4">
                {step === 0 ? (
                  <>
                    <DraftInput name="name" label="Project name" value={draft.info.name} errors={fields} onChange={(name) => setDraft({ ...draft, info: { ...draft.info, name } })} />
                    <DraftInput name="code" label="Project code" value={draft.info.code} errors={fields} hint="Use letters, numbers, and hyphens." onChange={(code) => setDraft({ ...draft, info: { ...draft.info, code } })} />
                    {programs.length ? (
                      <DraftSelect name="programTemplateId" label="Program template (optional)" value={draft.templateId} errors={fields} choices={programs.map((program) => ({ value: program.id, label: program.name }))} placeholder="Start without a template" onChange={selectTemplate} />
                    ) : <p className="text-sm text-muted-foreground">No program templates are available. You can enter your own milestones and commitments.</p>}
                    {templateLoading ? <p role="status" className="text-sm text-muted-foreground">Loading program template…</p> : null}
                    {templateError ? <Alert variant="error" role="alert">{templateError} <Button type="button" size="sm" variant="outline" onClick={() => { setTemplateError(""); setTemplateRetry(templateRetry + 1); }}>Retry</Button></Alert> : null}
                    <div className="grid gap-4 sm:grid-cols-2">
                      <DraftInput name="startDate" label="Start date" type="date" value={draft.info.startDate} errors={fields} onChange={(startDate) => setDraft({ ...draft, info: { ...draft.info, startDate } })} />
                      <DraftInput name="endDate" label="End date" type="date" value={draft.info.endDate} errors={fields} onChange={(endDate) => setDraft({ ...draft, info: { ...draft.info, endDate } })} />
                    </div>
                    <DraftInput name="description" label="Project description (optional)" multiline value={draft.info.description} errors={fields} onChange={(description) => setDraft({ ...draft, info: { ...draft.info, description } })} />
                  </>
                ) : null}
                {step === 1 ? (
                  <>
                    <DraftSelect name="grantId" label="CSR partner and grant" value={draft.funding.grantId} errors={fields} choices={grants.map((grant) => ({ value: grant.id, label: grant.label }))} placeholder="Choose a grant" onChange={(grantId) => setDraft({ ...draft, funding: { ...draft.funding, grantId } })} />
                    <DraftInput name="fundingAmount" label="Sanctioned amount" decimal value={draft.funding.fundingAmount} errors={fields} hint="Enter the amount in the grant’s currency, without commas." onChange={(fundingAmount) => setDraft({ ...draft, funding: { ...draft.funding, fundingAmount } })} />
                  </>
                ) : null}
                {step === 2 ? (
                  <>
                    {template?.kpis.length ? <p className="text-sm text-muted-foreground">Enter targets for the template indicators you want to include.</p> : null}
                    {template?.kpis.map((item) => {
                      const target = draft.templateTargets[item.id] ?? { targetValue: "", deadline: "" };
                      function update(patch: Partial<typeof target>) {
                        setDraft((value) => ({ ...value, templateTargets: { ...value.templateTargets, [item.id]: { ...target, ...patch } } }));
                      }
                      return (
                        <fieldset key={item.id} disabled={projectSaved} className="min-w-0 space-y-3 rounded-lg border border-border p-3">
                          <legend className="px-1 text-sm font-semibold">{item.name}</legend>
                          <div className="grid gap-4 sm:grid-cols-2">
                            <DraftInput name={`${item.id}.targetValue`} label={`Target (${item.unit})`} decimal value={target.targetValue} errors={fields} onChange={(targetValue) => update({ targetValue })} />
                            <DraftInput name={`${item.id}.deadline`} label="Deadline (optional)" type="date" value={target.deadline} errors={fields} hint="Defaults to the project end date." onChange={(deadline) => update({ deadline })} />
                          </div>
                        </fieldset>
                      );
                    })}
                    {!template?.kpis.length && !draft.indicators.length ? <p className="text-sm text-muted-foreground">No commitments added yet.</p> : null}
                    {draft.indicators.map((item, index) => (
                      <fieldset key={item.key} disabled={progress.indicators.includes(item.key)} className="min-w-0 space-y-3 rounded-lg border border-border p-3">
                        <legend className="px-1 text-sm font-semibold">Commitment {index + 1}</legend>
                        <DraftInput name={`${item.key}.name`} label="Deliverable" value={item.name} errors={fields} onChange={(name) => updateIndicator(item.key, { name })} />
                        <div className="grid gap-4 sm:grid-cols-2">
                          <DraftInput name={`${item.key}.unit`} label="Unit" value={item.unit} errors={fields} onChange={(unit) => updateIndicator(item.key, { unit })} />
                          <DraftInput name={`${item.key}.targetValue`} label="Target" decimal value={item.targetValue} errors={fields} onChange={(targetValue) => updateIndicator(item.key, { targetValue })} />
                        </div>
                        <DraftInput name={`${item.key}.deadline`} label="Deadline" type="date" value={item.deadline} errors={fields} onChange={(deadline) => updateIndicator(item.key, { deadline })} />
                        <Button type="button" variant="ghost" size="sm" aria-label={`Remove commitment ${index + 1}`} onClick={() => setDraft({ ...draft, indicators: draft.indicators.filter((row) => row.key !== item.key) })}><Trash2 aria-hidden="true" /> Remove</Button>
                      </fieldset>
                    ))}
                    <Button type="button" variant="outline" onClick={addCommitment}><Plus aria-hidden="true" /> Add commitment</Button>
                  </>
                ) : null}
                {step === 3 ? (
                  <>
                    {template?.milestones.length ? (
                      <ul className="space-y-2 rounded-lg border border-border p-3 text-sm">
                        {template.milestones.map((item) => <li key={item.id}><strong>{item.title}</strong> · {item.dueAfterDays} days from start, by project end</li>)}
                      </ul>
                    ) : null}
                    {!template?.milestones.length && !draft.milestones.length ? <p className="text-sm text-muted-foreground">No milestones added yet.</p> : null}
                    {draft.milestones.map((item, index) => {
                      function update(patch: Partial<typeof item>) {
                        setDraft((value) => ({ ...value, milestones: value.milestones.map((row) => row.key === item.key ? { ...row, ...patch } : row) }));
                      }
                      return (
                        <fieldset key={item.key} disabled={Boolean(progress.milestones[item.key])} className="min-w-0 space-y-3 rounded-lg border border-border p-3">
                          <legend className="px-1 text-sm font-semibold">Milestone {index + 1}</legend>
                          <DraftInput name={`${item.key}.title`} label="Milestone title" value={item.title} errors={fields} onChange={(title) => update({ title })} />
                          <DraftInput name={`${item.key}.targetDate`} label="Due date" type="date" value={item.targetDate} errors={fields} onChange={(targetDate) => update({ targetDate })} />
                          <DraftInput name={`${item.key}.description`} label="Description (optional)" multiline value={item.description} errors={fields} onChange={(description) => update({ description })} />
                          <Button type="button" variant="ghost" size="sm" aria-label={`Remove milestone ${index + 1}`} onClick={() => setDraft({ ...draft, milestones: draft.milestones.filter((row) => row.key !== item.key), indicators: draft.indicators.map((row) => row.milestoneKey === item.key ? { ...row, milestoneKey: "" } : row) })}><Trash2 aria-hidden="true" /> Remove</Button>
                        </fieldset>
                      );
                    })}
                    <Button type="button" variant="outline" onClick={() => setDraft({ ...draft, milestones: [...draft.milestones, { key: crypto.randomUUID(), title: "", targetDate: draft.info.endDate, description: "" }] })}><Plus aria-hidden="true" /> Add milestone</Button>
                  </>
                ) : null}
                {step === 4 ? (
                  <>
                    {template?.kpis.filter((item) => draft.templateTargets[item.id]?.targetValue.trim()).map((item) => (
                      <div key={item.id} className="rounded-lg border border-border p-3 text-sm">
                        <p className="font-semibold">{item.name}</p>
                        <p>{KPI_TYPE_LABELS[item.type]} · {KPI_AGGREGATION_LABELS[item.aggregation]} · {FREQUENCY_LABELS[item.frequency]}</p>
                      </div>
                    ))}
                    {!draft.indicators.length && !projectInput(draft).kpiTargets?.length ? <p className="text-sm text-muted-foreground">Add a donor commitment to define an indicator.</p> : null}
                    {draft.indicators.map((item) => (
                      <fieldset key={item.key} disabled={progress.indicators.includes(item.key)} className="min-w-0 space-y-3 rounded-lg border border-border p-3">
                        <legend className="px-1 text-sm font-semibold">{item.name}</legend>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <DraftSelect name={`${item.key}.type`} label="Indicator type" value={item.type} errors={fields} choices={choices(KPI_TYPE_LABELS)} onChange={(type) => updateIndicator(item.key, { type })} />
                          <DraftSelect name={`${item.key}.aggregation`} label="How values are combined" value={item.aggregation} errors={fields} choices={choices(KPI_AGGREGATION_LABELS)} onChange={(aggregation) => updateIndicator(item.key, { aggregation })} />
                          <DraftSelect name={`${item.key}.frequency`} label="Reporting frequency" value={item.frequency} errors={fields} choices={choices(FREQUENCY_LABELS)} onChange={(frequency) => updateIndicator(item.key, { frequency })} />
                          <DraftSelect name={`${item.key}.milestoneId`} label="Linked milestone (optional)" value={item.milestoneKey} errors={fields} choices={draft.milestones.map((row) => ({ value: row.key, label: row.title }))} placeholder="No milestone" onChange={(milestoneKey) => updateIndicator(item.key, { milestoneKey })} />
                        </div>
                      </fieldset>
                    ))}
                  </>
                ) : null}
                {step === 5 ? (
                  <>
                    {creatorAlwaysMember ? (
                      <div className="text-sm"><p className="font-medium">Partnership Manager</p><p>{users.find((user) => user.id === currentUserId)?.name ?? "You"}</p></div>
                    ) : (
                      <DraftSelect name="partnershipId" label="Partnership Manager" value={draft.partnershipId} errors={fields} choices={peopleOptions(partnership)} onChange={(partnershipId) => setDraft({ ...draft, partnershipId })} />
                    )}
                    <DraftSelect name="opsId" label="Operations Manager" value={draft.opsId} errors={fields} choices={peopleOptions(ops)} placeholder="Choose an Operations Manager" onChange={(opsId) => setDraft({ ...draft, opsId })} />
                    {ops.length ? <p className="text-sm text-muted-foreground">The selected Operations Manager gains access to the project workspace and can submit progress.</p> : <Alert>No Operations Manager is available. Ask an admin to add an Operations account.</Alert>}
                  </>
                ) : null}
              </fieldset>
            </CardContent>
            <CardFooter className="flex-wrap justify-between">
              {step === 0 ? (
                <Link href="/projects" className={buttonVariants({ variant: "outline" })}>Cancel</Link>
              ) : (
                <Button type="button" variant="outline" disabled={saving || unconfirmed || (projectSaved && step === 2)} onClick={() => move(step - 1)}><ArrowLeft aria-hidden="true" /> Previous</Button>
              )}
              <Button type="submit" loading={saving} disabled={unconfirmed || templateLoading || Boolean(templateError) || (step === 5 && !ops.length)}>
                {saving ? "Saving project…" : progress.projectId && step === 5 ? "Finish setup" : step === 5 ? "Initiate digital handover" : `Continue to ${SETUP_STEPS[step + 1]}`}
                {!saving && step < 5 ? <ArrowRight aria-hidden="true" /> : null}
              </Button>
            </CardFooter>
          </form>
        </Card>
        <Card>
          <CardHeader><CardTitle>Project setup summary</CardTitle></CardHeader>
          <CardContent>
            <dl className="space-y-3 text-sm">
              <div><dt className="text-muted-foreground">Project</dt><dd className="break-words font-medium">{draft.info.name || "—"}</dd></div>
              <div><dt className="text-muted-foreground">CSR partner and grant</dt><dd className="break-words font-medium">{grants.find((grant) => grant.id === draft.funding.grantId)?.label ?? "—"}</dd></div>
              <div><dt className="text-muted-foreground">Duration</dt><dd className="font-medium">{draft.info.startDate && draft.info.endDate ? `${formatDate(draft.info.startDate)} – ${formatDate(draft.info.endDate)}` : "—"}</dd></div>
              <div><dt className="text-muted-foreground">Sanctioned amount</dt><dd className="font-medium tabular-nums">{draft.funding.fundingAmount ? formatAmount(draft.funding.fundingAmount) : "—"}</dd></div>
              <div><dt className="text-muted-foreground">Commitments defined</dt><dd className="font-medium">{draft.indicators.length + (projectInput(draft).kpiTargets?.length ?? 0)}</dd></div>
              <div><dt className="text-muted-foreground">Operations Manager</dt><dd className="font-medium">{ops.find((person) => person.id === draft.opsId)?.name ?? "—"}</dd></div>
            </dl>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
