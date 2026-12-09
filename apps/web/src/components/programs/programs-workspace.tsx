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
  type ProgramTemplateDetail,
  type ProgramTemplateSummary,
} from "@nirman/shared";
import { apiGet, apiPost, apiPut } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { KpiBulletBar } from "@/components/ui/kpi-bullet-bar";
import { Label } from "@/components/ui/label";
import { MoneyComparisonBar } from "@/components/ui/money-bar";
import { NativeSelect } from "@/components/ui/native-select";
import { StatCard } from "@/components/ui/stat-card";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";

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
  const [rollup, setRollup] = useState<ProgramRollup | null>(null);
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
    apiGet<ProgramRollup>(`/api/programs/${selectedId}/rollup`)
      .then((res) => {
        if (active) setRollup(res);
      })
      .catch(() => {
        if (active) setRollup(null);
      })
      .finally(() => {
        if (active) setLoadingRollup(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId]);

  async function refreshList(): Promise<void> {
    const res = await apiGet<{ templates: ProgramTemplateSummary[] }>("/api/programs?includeArchived=true");
    setTemplates(res.templates);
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
                <CardContent className="p-6 text-sm text-slate-500">Computing cross-project impact roll-up...</CardContent>
              </Card>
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

                <Card>
                  <CardHeader>
                    <CardTitle>Cross-project KPI roll-up</CardTitle>
                    <CardDescription>Only identical indicator names and units are summed together; approved figures only.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {rollup.kpis.length === 0 ? (
                      <p className="text-sm text-slate-500">No tracked KPIs across this programme&apos;s projects yet.</p>
                    ) : (
                      <KpiBulletBar
                        kpis={rollup.kpis.map((k) => {
                          const targetNum = Number(k.target);
                          const achNum = Number(k.achieved);
                          const pct = targetNum > 0 ? Math.min(100, Math.round((achNum / targetNum) * 100)) : null;
                          return {
                            kpiId: `${k.name}|${k.unit}`,
                            name: `${k.name} (${k.projectCount} project${k.projectCount === 1 ? "" : "s"})`,
                            unit: k.unit,
                            type: "OUTPUT",
                            aggregation: k.aggregation,
                            achieved: k.achieved,
                            target: targetNum > 0 ? k.target : null,
                            deadline: null,
                            planned: null,
                            percentOfTarget: pct,
                          };
                        })}
                      />
                    )}
                  </CardContent>
                </Card>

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
            <div className="flex items-center justify-between">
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
            {kpis.map((k, idx) => (
              <div key={idx} className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-2">
                <Input
                  placeholder="KPI name (e.g., Youth placed)"
                  aria-label={`KPI ${idx + 1} name`}
                  value={k.name}
                  onChange={(e) => setKpis((prev) => prev.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r)))}
                />
                <Input
                  placeholder="Unit (e.g., youth, schools)"
                  aria-label={`KPI ${idx + 1} unit`}
                  value={k.unit}
                  onChange={(e) => setKpis((prev) => prev.map((r, i) => (i === idx ? { ...r, unit: e.target.value } : r)))}
                />
                <NativeSelect
                  aria-label={`KPI ${idx + 1} type`}
                  value={k.type}
                  onChange={(e) => setKpis((prev) => prev.map((r, i) => (i === idx ? { ...r, type: e.target.value as DraftKpi["type"] } : r)))}
                >
                  {KPI_TYPES.map((val) => (
                    <option key={val} value={val}>{KPI_TYPE_LABELS[val]}</option>
                  ))}
                </NativeSelect>
                <div className="flex gap-2">
                  <NativeSelect
                    aria-label={`KPI ${idx + 1} aggregation`}
                    value={k.aggregation}
                    onChange={(e) => setKpis((prev) => prev.map((r, i) => (i === idx ? { ...r, aggregation: e.target.value as DraftKpi["aggregation"] } : r)))}
                  >
                    {KPI_AGGREGATIONS.map((val) => (
                      <option key={val} value={val}>{KPI_AGGREGATION_LABELS[val]}</option>
                    ))}
                  </NativeSelect>
                  <NativeSelect
                    aria-label={`KPI ${idx + 1} frequency`}
                    value={k.frequency}
                    onChange={(e) => setKpis((prev) => prev.map((r, i) => (i === idx ? { ...r, frequency: e.target.value as DraftKpi["frequency"] } : r)))}
                  >
                    {REPORTING_FREQUENCIES.map((val) => (
                      <option key={val} value={val}>{val === "MONTHLY" ? "Monthly" : "Quarterly"}</option>
                    ))}
                  </NativeSelect>
                  {kpis.length > 1 ? (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Remove KPI ${idx + 1}`}
                      onClick={() => setKpis((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="h-4 w-4 text-slate-400" />
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-3 border-t border-slate-200 pt-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Standard milestones</h3>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setMilestones((prev) => [...prev, { title: "", description: "", dueAfterDays: "60" }])}
              >
                <Plus aria-hidden="true" /> Add milestone
              </Button>
            </div>
            {milestones.map((m, idx) => (
              <div key={idx} className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-[1fr_110px_auto]">
                <Input
                  placeholder="Milestone title"
                  aria-label={`Milestone ${idx + 1} title`}
                  value={m.title}
                  onChange={(e) => setMilestones((prev) => prev.map((r, i) => (i === idx ? { ...r, title: e.target.value } : r)))}
                />
                <Input
                  type="number"
                  min={0}
                  max={3650}
                  aria-label={`Milestone ${idx + 1} days after start`}
                  value={m.dueAfterDays}
                  onChange={(e) => setMilestones((prev) => prev.map((r, i) => (i === idx ? { ...r, dueAfterDays: e.target.value } : r)))}
                />
                {milestones.length > 1 ? (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Remove milestone ${idx + 1}`}
                    onClick={() => setMilestones((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <Trash2 className="h-4 w-4 text-slate-400" />
                  </Button>
                ) : null}
              </div>
            ))}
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
