"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  BarChart3,
  Building2,
  Layers,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Target,
  Trash2,
} from "lucide-react";
import {
  FUND_ORIGIN_LABELS,
  KPI_AGGREGATIONS,
  KPI_AGGREGATION_LABELS,
  KPI_TYPES,
  KPI_TYPE_LABELS,
  PARTNER_KIND_LABELS,
  REPORTING_FREQUENCIES,
  formatAmount,
  type ProgramRollup,
  type ProgramRollupKpi,
  type KpiType,
  type ProgramTemplateDetail,
  type ProgramTemplateSummary,
} from "@nirman/shared";
import { apiGet, apiPost, apiPut } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MoneyComparisonBar } from "@/components/ui/money-bar";
import { NativeSelect } from "@/components/ui/native-select";
import { StatCard } from "@/components/ui/stat-card";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";

type ProgrammeRollup = Omit<ProgramRollup, "kpis"> & { kpis: (ProgramRollupKpi & { type: KpiType })[] };

const typeHeading: Record<KpiType, string> = { ACTIVITY: "Activities", OUTPUT: "Outputs", OUTCOME: "Outcomes" };

interface DraftKpi {
  name: string;
  unit: string;
  type: "ACTIVITY" | "OUTPUT" | "OUTCOME";
  aggregation: "CUMULATIVE" | "INCREMENTAL";
  frequency: "MONTHLY" | "QUARTERLY";
}

interface DraftMilestone {
  title: string;
  description: string;
  dueAfterDays: string;
}

export function ProgramsWorkspace({
  initialTemplates,
  canManage,
}: {
  initialTemplates: ProgramTemplateSummary[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [templates, setTemplates] = useState<ProgramTemplateSummary[]>(initialTemplates);
  const [selectedId, setSelectedId] = useState<string>(initialTemplates.find((t) => !t.archivedAt)?.id ?? initialTemplates[0]?.id ?? "");
  const [rollup, setRollup] = useState<ProgrammeRollup | null>(null);
  const [rollupError, setRollupError] = useState<string | null>(null);
  const [rollupRevision, setRollupRevision] = useState(0);
  const [loadingRollup, setLoadingRollup] = useState(false);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [siteLabel, setSiteLabel] = useState("School");
  const [description, setDescription] = useState("");
  const [kpis, setKpis] = useState<DraftKpi[]>([
    { name: "", unit: "", type: "OUTPUT", aggregation: "CUMULATIVE", frequency: "MONTHLY" },
  ]);
  const [milestones, setMilestones] = useState<DraftMilestone[]>([
    { title: "", description: "", dueAfterDays: "30" },
  ]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedId) {
      setRollup(null);
      return;
    }
    let active = true;
    setLoadingRollup(true);
    setRollupError(null);
    apiGet<ProgrammeRollup>(`/api/programs/${selectedId}/rollup`)
      .then((res) => {
        if (active) setRollup(res);
      })
      .catch((error: unknown) => {
        if (active) {
          setRollup(null);
          setRollupError(error instanceof ApiRequestError ? error.message : "Could not load the roll-up.");
        }
      })
      .finally(() => {
        if (active) setLoadingRollup(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId, rollupRevision]);

  async function refreshList(): Promise<void> {
    const res = await apiGet<{ templates: ProgramTemplateSummary[] }>("/api/programs?includeArchived=true");
    setTemplates(res.templates);
    setRollupRevision((revision) => revision + 1);
    router.refresh();
  }

  function openNew(): void {
    setEditingId(null);
    setName("");
    setSiteLabel("School");
    setDescription("");
    setKpis([{ name: "", unit: "", type: "OUTPUT", aggregation: "CUMULATIVE", frequency: "MONTHLY" }]);
    setMilestones([{ title: "", description: "", dueAfterDays: "30" }]);
    setFormError(null);
    setEditorOpen(true);
  }

  async function openEdit(id: string): Promise<void> {
    setFormError(null);
    try {
      const { template } = await apiGet<{ template: ProgramTemplateDetail }>(`/api/programs/${id}`);
      setEditingId(template.id);
      setName(template.name);
      setSiteLabel(template.siteLabel);
      setDescription(template.description ?? "");
      setKpis(
        template.kpis.length
          ? template.kpis.map((k) => ({
              name: k.name,
              unit: k.unit,
              type: k.type,
              aggregation: k.aggregation,
              frequency: k.frequency,
            }))
          : [{ name: "", unit: "", type: "OUTPUT", aggregation: "CUMULATIVE", frequency: "MONTHLY" }]
      );
      setMilestones(
        template.milestones.length
          ? template.milestones.map((m) => ({
              title: m.title,
              description: m.description ?? "",
              dueAfterDays: String(m.dueAfterDays),
            }))
          : [{ title: "", description: "", dueAfterDays: "30" }]
      );
      setEditorOpen(true);
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : "Could not load template.");
    }
  }

  async function saveTemplate(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setFormError(null);
    if (kpis.some((kpi) => Boolean(kpi.name.trim()) !== Boolean(kpi.unit.trim()))) {
      setFormError("Enter both a name and a unit for each KPI you add.");
      return;
    }
    if (milestones.some((milestone) => milestone.description.trim() && !milestone.title.trim())) {
      setFormError("Enter a title for each milestone you describe.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        siteLabel: siteLabel.trim() || "Site",
        description: description.trim() || null,
        kpis: kpis.filter((k) => k.name.trim() && k.unit.trim()).map((k) => ({ ...k, name: k.name.trim(), unit: k.unit.trim() })),
        milestones: milestones
          .filter((m) => m.title.trim())
          .map((m) => ({
            title: m.title.trim(),
            description: m.description.trim() || null,
            dueAfterDays: Number(m.dueAfterDays || 30),
          })),
      };
      if (editingId) {
        await apiPut(`/api/programs/${editingId}`, payload);
        toast.success("Programme template updated (existing projects stay unchanged).");
      } else {
        const res = await apiPost<{ id: string }>("/api/programs", payload);
        toast.success("Programme template created.");
        setSelectedId(res.id);
      }
      setEditorOpen(false);
      await refreshList();
    } catch (err) {
      setFormError(err instanceof ApiRequestError ? err.message : "Could not save programme template.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleArchive(item: ProgramTemplateSummary): Promise<void> {
    try {
      if (item.archivedAt) {
        await apiPost(`/api/programs/${item.id}/restore`, {});
        toast.success(`Restored ${item.name}.`);
      } else {
        await apiPost(`/api/programs/${item.id}/archive`, {});
        toast.success(`Archived ${item.name}.`);
      }
      await refreshList();
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : "Could not update status.");
    }
  }

  return (
    <div className="space-y-6">
      {canManage ? (
        <div className="flex justify-end">
          <Button type="button" onClick={openNew}>
            <Plus aria-hidden="true" /> New programme template
          </Button>
        </div>
      ) : null}

      {templates.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No programme templates yet"
          description="Create reusable Nirmaan blueprints (e.g., Digital Classrooms, Skilling Centres) so projects start with consistent KPIs."
        />
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
          <aside className="space-y-2" aria-label="Programme templates">
            {templates.map((t) => {
              const active = selectedId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  aria-pressed={active}
                  className={
                    active
                      ? "w-full rounded-xl border-2 border-indigo-600 bg-white p-4 text-left shadow-xs"
                      : "w-full rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-slate-300"
                  }
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-slate-900">{t.name}</p>
                    {t.archivedAt ? (
                      <Badge variant="secondary">Archived</Badge>
                    ) : (
                      <Badge variant="info">{t.projectCount} project{t.projectCount === 1 ? "" : "s"}</Badge>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Unit: {t.siteLabel} · {t.kpiCount} KPI{t.kpiCount === 1 ? "" : "s"} · {t.milestoneCount} milestone{t.milestoneCount === 1 ? "" : "s"}
                  </p>
                </button>
              );
            })}
          </aside>

          <section aria-label="Programme roll-up analytics" className="min-w-0 space-y-6">
            {loadingRollup ? (
              <Card>
                <CardContent className="p-6 text-sm text-slate-600"><p role="status">Loading programme figures…</p></CardContent>
              </Card>
            ) : rollupError ? (
              <Alert variant="error" role="alert" title="Could not load programme figures">
                <p>{rollupError}</p>
                <Button type="button" size="sm" variant="outline" onClick={() => setRollupRevision((revision) => revision + 1)}>Try again</Button>
              </Alert>
            ) : rollup ? (
              <>
                <Card>
                  <CardHeader
                    actions={
                      canManage ? (
                        <div className="flex flex-wrap gap-2">
                          <Button type="button" size="sm" variant="outline" onClick={() => void openEdit(rollup.program.id)}>
                            <Pencil aria-hidden="true" /> Edit template
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => void toggleArchive(rollup.program)}
                          >
                            {rollup.program.archivedAt ? (
                              <>
                                <RotateCcw aria-hidden="true" /> Restore
                              </>
                            ) : (
                              <>
                                <Archive aria-hidden="true" /> Archive
                              </>
                            )}
                          </Button>
                        </div>
                      ) : undefined
                    }
                  >
                    <CardTitle>{rollup.program.name}</CardTitle>
                    <CardDescription>
                      {rollup.program.description ?? `Standardized Nirmaan blueprint per ${rollup.program.siteLabel.toLowerCase()}.`}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="grid gap-3 sm:grid-cols-3">
                    <StatCard label="Projects" value={rollup.projects.length} icon={Building2} tone="indigo" />
                    <StatCard label={`${rollup.program.siteLabel}s covered`} value={rollup.siteCount} icon={MapPin} tone="emerald" />
                    <StatCard
                      label="States / UTs"
                      value={rollup.states.length || 0}
                      hint={rollup.states.length ? rollup.states.join(", ") : "Add sites inside projects"}
                      icon={BarChart3}
                      tone="slate"
                    />
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Cross-project KPI roll-up</CardTitle>
                    <CardDescription>Approved figures against current project targets, grouped by KPI type.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-5">
                    {rollup.kpis.length === 0 ? (
                      <p className="text-sm text-slate-600">No projects you can access track KPIs for this programme yet.</p>
                    ) : KPI_TYPES.map((type) => {
                      const rows = rollup.kpis.filter((kpi) => kpi.type === type);
                      if (!rows.length) return null;
                      return (
                        <section key={type} aria-label={typeHeading[type]} className="space-y-2">
                          <h3 className="text-sm font-semibold text-indigo-700">{typeHeading[type]}</h3>
                          <ul className="grid gap-2 sm:grid-cols-2">
                            {rows.map((kpi) => (
                              <li key={JSON.stringify([kpi.name, kpi.unit, kpi.aggregation])} className="min-w-0 rounded-xl border border-slate-200 p-3">
                                <p className="break-words font-semibold text-slate-900">{kpi.name}</p>
                                <p className="text-xs text-slate-600">{kpi.unit} · {kpi.projectCount} {kpi.projectCount === 1 ? "project" : "projects"} · {KPI_AGGREGATION_LABELS[kpi.aggregation]}</p>
                                <dl className="mt-3 grid grid-cols-2 gap-2">
                                  <div><dt className="text-xs text-slate-600">Achieved</dt><dd className="break-words font-semibold tabular-nums text-slate-900">{formatAmount(kpi.achieved)}</dd></div>
                                  <div><dt className="text-xs text-slate-600">Target</dt><dd className="break-words font-semibold tabular-nums text-slate-900">{formatAmount(kpi.target)}</dd></div>
                                </dl>
                              </li>
                            ))}
                          </ul>
                        </section>
                      );
                    })}
                  </CardContent>
                </Card>

                {rollup.money.length > 0 ? (
                  <Card>
                    <CardHeader>
                      <CardTitle>Programme funding & utilization</CardTitle>
                      <CardDescription>Aggregated strictly within projects accessible to you.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-5">
                      {rollup.money.map((m) => (
                        <div key={m.currency} className="space-y-2">
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{m.currency}</p>
                          <MoneyComparisonBar
                            allocated={m.allocated}
                            received={m.received}
                            spent={m.spent}
                            currency={m.currency}
                          />
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                ) : null}

                <div className="grid gap-6 md:grid-cols-2">
                  <Card>
                    <CardHeader>
                      <CardTitle>Projects using this blueprint</CardTitle>
                    </CardHeader>
                    <CardContent>
                      {rollup.projects.length === 0 ? (
                        <p className="text-sm text-slate-500">No active projects created from this template yet.</p>
                      ) : (
                        <ul className="divide-y divide-slate-100 text-sm">
                          {rollup.projects.map((p) => (
                            <li key={p.id} className="flex items-center justify-between gap-2 py-2.5">
                              <div>
                                <Link href={`/projects/${p.id}`} className="font-medium text-slate-900 hover:text-indigo-700">
                                  {p.name}
                                </Link>
                                <p className="text-xs text-slate-500">
                                  {p.code} · {p.siteCount} {rollup.program.siteLabel.toLowerCase()}
                                  {p.siteCount === 1 ? "" : "s"}
                                  {p.states.length ? ` · ${p.states.join(", ")}` : ""}
                                </p>
                              </div>
                              <Badge variant="outline">{p.status}</Badge>
                            </li>
                          ))}
                        </ul>
                      )}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Supporting funders</CardTitle>
                    </CardHeader>
                    <CardContent>
                      {rollup.funders.length === 0 ? (
                        <p className="text-sm text-slate-500">No grants allocated yet.</p>
                      ) : (
                        <ul className="divide-y divide-slate-100 text-sm">
                          {rollup.funders.map((f, idx) => (
                            <li key={`${f.partnerId}-${idx}`} className="py-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <Link href={`/partners/${f.partnerId}`} className="font-medium text-slate-900 hover:text-indigo-700">
                                  {f.name}
                                </Link>
                                <Badge variant={f.fundOrigin === "FCRA" ? "default" : "outline"}>
                                  {FUND_ORIGIN_LABELS[f.fundOrigin]}
                                </Badge>
                              </div>
                              <p className="text-xs text-slate-500 tabular-nums">
                                {PARTNER_KIND_LABELS[f.kind]} · Allocated {f.currency} {formatAmount(f.allocated)} · Received {f.currency} {formatAmount(f.received)}
                              </p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </CardContent>
                  </Card>
                </div>
              </>
            ) : null}
          </section>
        </div>
      )}

      <Drawer open={editorOpen} onOpenChange={setEditorOpen}>
        <DrawerContent
          title={editingId ? "Edit programme template" : "Create programme template"}
          description="Blueprints seed standard KPIs & milestones when starting new projects. Editing never changes existing projects."
        >
        <form onSubmit={saveTemplate} className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="tpl-name">Programme name</Label>
              <Input id="tpl-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Vidya Help Line / Digital Labs" required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="tpl-site-label">Place of work label</Label>
              <Input id="tpl-site-label" value={siteLabel} onChange={(e) => setSiteLabel(e.target.value)} placeholder="School, Center, Clinic..." required />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="tpl-desc">Description</Label>
            <Textarea id="tpl-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Objective, Schedule VII domain & field approach..." />
          </div>

          <div className="space-y-3 border-t border-slate-200 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                <Target className="h-4 w-4 text-indigo-600" aria-hidden="true" /> Standard KPIs
              </h3>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setKpis((prev) => [...prev, { name: "", unit: "", type: "OUTPUT", aggregation: "CUMULATIVE", frequency: "MONTHLY" }])}
              >
                <Plus aria-hidden="true" /> Add KPI
              </Button>
            </div>
            <p className="text-sm text-slate-600">Choose the type, unit and how to count each KPI. Projects set their own targets.</p>
            {kpis.map((k, idx) => {
              const id = `template-kpi-${idx}`;
              function update(change: Partial<DraftKpi>) {
                setKpis((rows) => rows.map((row, i) => i === idx ? { ...row, ...change } : row));
              }
              return (
                <fieldset key={idx} className="grid min-w-0 gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-2">
                  <legend className="max-w-full truncate px-1 text-sm font-semibold text-slate-800">{k.name || `KPI ${idx + 1}`}</legend>
                  <div className="min-w-0 space-y-1"><Label htmlFor={`${id}-name`}>KPI name</Label>
                    <Input id={`${id}-name`} value={k.name} onChange={(e) => update({ name: e.target.value })} /></div>
                  <div className="min-w-0 space-y-1"><Label htmlFor={`${id}-unit`}>Unit</Label>
                    <Input id={`${id}-unit`} value={k.unit} onChange={(e) => update({ unit: e.target.value })} /></div>
                  <div className="min-w-0 space-y-1"><Label htmlFor={`${id}-type`}>KPI type</Label>
                    <NativeSelect id={`${id}-type`} value={k.type} onChange={(e) => update({ type: e.target.value as DraftKpi["type"] })}>
                      {KPI_TYPES.map((val) => <option key={val} value={val}>{KPI_TYPE_LABELS[val]}</option>)}
                    </NativeSelect></div>
                  <div className="min-w-0 space-y-1"><Label htmlFor={`${id}-count`}>How to count</Label>
                    <NativeSelect id={`${id}-count`} value={k.aggregation} onChange={(e) => update({ aggregation: e.target.value as DraftKpi["aggregation"] })}>
                      {KPI_AGGREGATIONS.map((val) => <option key={val} value={val}>{KPI_AGGREGATION_LABELS[val]}</option>)}
                    </NativeSelect></div>
                  <div className="min-w-0 space-y-1"><Label htmlFor={`${id}-frequency`}>Reporting frequency</Label>
                    <NativeSelect id={`${id}-frequency`} value={k.frequency} onChange={(e) => update({ frequency: e.target.value as DraftKpi["frequency"] })}>
                      {REPORTING_FREQUENCIES.map((val) => <option key={val} value={val}>{val === "MONTHLY" ? "Monthly" : "Quarterly"}</option>)}
                    </NativeSelect></div>
                  <Button type="button" size="sm" variant="ghost" className="self-end justify-self-start"
                    onClick={() => setKpis((rows) => rows.filter((_, i) => i !== idx))}>
                    <Trash2 aria-hidden="true" /> Remove KPI <span className="sr-only">{idx + 1}</span>
                  </Button>
                </fieldset>
              );
            })}
          </div>

          <div className="space-y-3 border-t border-slate-200 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">Standard milestones</h3>
              <Button type="button" size="sm" variant="outline"
                onClick={() => setMilestones((rows) => [...rows, { title: "", description: "", dueAfterDays: "60" }])}>
                <Plus aria-hidden="true" /> Add milestone
              </Button>
            </div>
            {milestones.map((m, idx) => {
              const id = `template-milestone-${idx}`;
              function update(change: Partial<DraftMilestone>) {
                setMilestones((rows) => rows.map((row, i) => i === idx ? { ...row, ...change } : row));
              }
              return (
                <fieldset key={idx} className="grid min-w-0 gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-2">
                  <legend className="max-w-full truncate px-1 text-sm font-semibold text-slate-800">{m.title || `Milestone ${idx + 1}`}</legend>
                  <div className="min-w-0 space-y-1"><Label htmlFor={`${id}-title`}>Title</Label>
                    <Input id={`${id}-title`} value={m.title} onChange={(e) => update({ title: e.target.value })} /></div>
                  <div className="min-w-0 space-y-1"><Label htmlFor={`${id}-due`}>Days after project start</Label>
                    <Input id={`${id}-due`} type="number" min={0} max={3650} value={m.dueAfterDays} onChange={(e) => update({ dueAfterDays: e.target.value })} /></div>
                  <div className="space-y-1 sm:col-span-2"><Label htmlFor={`${id}-description`}>Description</Label>
                    <Textarea id={`${id}-description`} rows={2} value={m.description} onChange={(e) => update({ description: e.target.value })} /></div>
                  <Button type="button" size="sm" variant="ghost" className="justify-self-start"
                    onClick={() => setMilestones((rows) => rows.filter((_, i) => i !== idx))}>
                    <Trash2 aria-hidden="true" /> Remove milestone <span className="sr-only">{idx + 1}</span>
                  </Button>
                </fieldset>
              );
            })}
          </div>

          {formError ? <p role="alert" className="text-sm text-red-700">{formError}</p> : null}

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <Button type="button" variant="ghost" onClick={() => setEditorOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>{editingId ? "Save template changes" : "Create template"}</Button>
          </div>
        </form>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
