"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { ProgramTemplateDetail } from "@nirman/shared";
import { apiGet } from "@/lib/api-client";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { createProjectAction } from "@/lib/project-actions";
import { CardActionForm, Field } from "./form-parts";

interface CreateProjectFormProps {
  grants: { id: string; label: string }[];
  users: { id: string; name: string; email: string; role: string }[];
  programs: { id: string; name: string; siteLabel: string }[];
  currentUserId: string;
  creatorAlwaysMember: boolean;
}

function SectionRow({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="grid gap-6 py-6 first:pt-0 last:pb-0 lg:grid-cols-3">
      <div className="space-y-1">
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        <p className="text-sm text-slate-500">{description}</p>
      </div>
      <div className="space-y-4 lg:col-span-2">{children}</div>
    </section>
  );
}

export function CreateProjectForm({
  grants,
  users,
  programs,
  currentUserId,
  creatorAlwaysMember,
}: CreateProjectFormProps) {
  const id = "project";
  const [templateId, setTemplateId] = useState("");
  const [template, setTemplate] = useState<ProgramTemplateDetail | null>(null);
  const [kpiTargets, setKpiTargets] = useState<Record<string, { included: boolean; targetValue: string; deadline: string }>>({});

  useEffect(() => {
    if (!templateId) {
      setTemplate(null);
      setKpiTargets({});
      return;
    }
    apiGet<{ template: ProgramTemplateDetail }>(`/api/programs/${encodeURIComponent(templateId)}`)
      .then((res) => {
        setTemplate(res.template);
        setKpiTargets(
          Object.fromEntries(
            res.template.kpis.map((k) => [k.id, { included: true, targetValue: "", deadline: "" }])
          )
        );
      })
      .catch(() => setTemplate(null));
  }, [templateId]);

  const serializedTargets = JSON.stringify(
    Object.entries(kpiTargets)
      .filter(([, cfg]) => cfg.included && cfg.targetValue.trim() !== "")
      .map(([templateKpiId, cfg]) => ({
        templateKpiId,
        targetValue: cfg.targetValue.trim(),
        ...(cfg.deadline ? { deadline: cfg.deadline } : {}),
      }))
  );

  return (
    <CardActionForm
      action={createProjectAction}
      submitLabel="Create project"
      contentClassName="space-y-0 divide-y divide-slate-200"
    >
      {(state) => (
        <>
          <SectionRow title="Basics" description="Code, display name, and a short summary for the team.">
            <Field idPrefix={id} name="code" label="Project code" state={state} hint="For example NIR-2026-02">
              {(props) => <Input {...props} required maxLength={32} />}
            </Field>
            <Field idPrefix={id} name="name" label="Project name" state={state}>
              {(props) => <Input {...props} required maxLength={200} />}
            </Field>
            <Field idPrefix={id} name="description" label="Description (optional)" state={state}>
              {(props) => <Textarea {...props} maxLength={2000} />}
            </Field>
          </SectionRow>

          {programs.length > 0 ? (
            <SectionRow
              title="Programme template (optional)"
              description="Copy standard milestones and KPIs from a Nirmaan programme template, then set grant targets."
            >
              <input type="hidden" name="kpiTargetsJson" value={serializedTargets} />
              <Field idPrefix={id} name="programTemplateId" label="Programme template" state={state}>
                {(props) => (
                  <NativeSelect
                    {...props}
                    value={templateId}
                    onChange={(e) => setTemplateId(e.target.value)}
                  >
                    <option value="">Blank project (add milestones and KPIs later)</option>
                    {programs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.siteLabel}s)
                      </option>
                    ))}
                  </NativeSelect>
                )}
              </Field>
              {template ? (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm">
                  <p className="text-xs text-slate-600">
                    Copies {template.milestones.length} milestone{template.milestones.length === 1 ? "" : "s"}. Choose which KPIs to commit to and enter targets:
                  </p>
                  {template.kpis.map((k) => {
                    const cfg = kpiTargets[k.id] ?? { included: true, targetValue: "", deadline: "" };
                    return (
                      <div key={k.id} className="grid gap-2 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-3 sm:items-center">
                        <label className="flex items-center gap-2 font-medium text-slate-900">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-indigo-600"
                            checked={cfg.included}
                            onChange={(e) =>
                              setKpiTargets((prev) => ({
                                ...prev,
                                [k.id]: { ...cfg, included: e.target.checked },
                              }))
                            }
                          />
                          <span>
                            {k.name} <span className="text-xs font-normal text-slate-500">({k.unit})</span>
                          </span>
                        </label>
                        <Input
                          inputMode="decimal"
                          placeholder={`Target (${k.unit})`}
                          disabled={!cfg.included}
                          value={cfg.targetValue}
                          onChange={(e) =>
                            setKpiTargets((prev) => ({
                              ...prev,
                              [k.id]: { ...cfg, targetValue: e.target.value },
                            }))
                          }
                        />
                        <Input
                          type="date"
                          aria-label={`${k.name} deadline`}
                          disabled={!cfg.included}
                          value={cfg.deadline}
                          onChange={(e) =>
                            setKpiTargets((prev) => ({
                              ...prev,
                              [k.id]: { ...cfg, deadline: e.target.value },
                            }))
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </SectionRow>
          ) : null}

          <SectionRow title="Dates" description="Planned start and end dates for this project.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field idPrefix={id} name="startDate" label="Start date" state={state}>
                {(props) => <Input {...props} type="date" required />}
              </Field>
              <Field idPrefix={id} name="endDate" label="End date" state={state}>
                {(props) => <Input {...props} type="date" required />}
              </Field>
            </div>
          </SectionRow>

          <SectionRow title="Funding" description="Choose the donor grant and sanctioned allocation.">
            <Field idPrefix={id} name="grantId" label="Partner and grant" state={state}>
              {(props) => (
                <NativeSelect {...props} required defaultValue="">
                  <option value="" disabled>
                    Choose a partner grant
                  </option>
                  {grants.map((grant) => (
                    <option key={grant.id} value={grant.id}>
                      {grant.label}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
            <Field idPrefix={id} name="fundingAmount" label="Sanctioned amount from this grant" state={state}>
              {(props) => <Input {...props} required inputMode="decimal" />}
            </Field>
          </SectionRow>

          <SectionRow title="Team" description="Only listed members can open or update this project.">
            <fieldset className="space-y-3">
              <legend className="text-sm font-medium text-slate-800">Members</legend>
              {creatorAlwaysMember ? (
                <p className="text-xs text-slate-500">You are always added to projects you create.</p>
              ) : null}
              <div className="grid gap-2.5 sm:grid-cols-2">
                {users.map((user) => {
                  const locked = creatorAlwaysMember && user.id === currentUserId;
                  return (
                    <label
                      key={user.id}
                      className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-white p-3 text-sm transition-colors hover:bg-slate-50 has-[:checked]:border-indigo-300 has-[:checked]:bg-indigo-50/40"
                    >
                      <input
                        type="checkbox"
                        name="memberIds"
                        value={user.id}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-indigo-600"
                        defaultChecked={locked}
                        disabled={locked}
                      />
                      <span className="min-w-0 break-words">
                        <span className="block font-medium text-slate-900">{user.name}</span>
                        <span className="block text-xs text-slate-500">
                          {user.role} · {user.email}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </SectionRow>
        </>
      )}
    </CardActionForm>
  );
}
