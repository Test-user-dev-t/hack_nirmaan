"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Archive, BarChart3, Plus, RotateCcw, X } from "lucide-react";
import type { ProgramRollup, ProgramTemplateSummary } from "@nirman/shared";
import { apiGet, apiPost } from "@/lib/api-client";
import { formatCount } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";

export function ProgramsWorkspace({
  initialPrograms,
  canManage,
}: {
  initialPrograms: ProgramTemplateSummary[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [programs, setPrograms] = useState(initialPrograms);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [siteLabel, setSiteLabel] = useState("Site");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const [rollup, setRollup] = useState<ProgramRollup | null>(null);
  const [loadingRollup, setLoadingRollup] = useState(false);

  async function refresh(): Promise<void> {
    const res = await apiGet<{ templates: ProgramTemplateSummary[] }>("/api/programs?includeArchived=true");
    setPrograms(res.templates);
    router.refresh();
  }

  async function createProgram(event: FormEvent): Promise<void> {
    event.preventDefault();
    setSaving(true);
    try {
      await apiPost("/api/programs", {
        name: name.trim(),
        siteLabel: siteLabel.trim() || "Site",
        description: description.trim() || null,
        kpis: [],
        milestones: [],
      });
      setName("");
      setDescription("");
      setSiteLabel("Site");
      setShowCreate(false);
      toast.success("Programme template created");
      await refresh();
    } catch (e) {
      toast.error("Could not create programme", e instanceof Error ? e.message : "Try again.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleArchive(p: ProgramTemplateSummary): Promise<void> {
    try {
      await apiPost(`/api/programs/${p.id}/${p.archivedAt ? "restore" : "archive"}`, {});
      toast.success(p.archivedAt ? "Programme restored" : "Programme archived");
      await refresh();
    } catch (e) {
      toast.error("Action failed", e instanceof Error ? e.message : "Try again.");
    }
  }

  async function openRollup(id: string): Promise<void> {
    setLoadingRollup(true);
    try {
      const data = await apiGet<ProgramRollup>(`/api/programs/${id}/rollup`);
      setRollup(data);
    } catch (e) {
      toast.error("Could not load rollup", e instanceof Error ? e.message : "Try again.");
    } finally {
      setLoadingRollup(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="PROGRAMME CATALOG"
        title="Programmes"
        description="Reusable templates of KPIs and milestones, plus cross-project roll-ups."
        actions={
          canManage ? (
            <Button onClick={() => setShowCreate((v) => !v)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              New programme
            </Button>
          ) : (
            <Badge variant="secondary">Oversight view · Read-only</Badge>
          )
        }
      />

      {canManage && showCreate ? (
        <Card className="border-brand/40">
          <CardHeader>
            <CardTitle>Create programme template</CardTitle>
            <CardDescription>Projects created from a template copy its KPIs and milestones.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={createProgram} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="prog-name">Programme name</Label>
                <Input id="prog-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Digital classrooms" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="prog-site">Site label</Label>
                <Input id="prog-site" required value={siteLabel} onChange={(e) => setSiteLabel(e.target.value)} placeholder="School, Village, Centre" />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="prog-desc">Description (optional)</Label>
                <Textarea id="prog-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
              <div className="flex justify-end gap-2 sm:col-span-2">
                <Button type="button" variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
                <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save programme"}</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {programs.map((p) => (
          <Card key={p.id}>
            <CardHeader
              actions={
                <Badge variant={p.archivedAt ? "secondary" : "success"}>{p.archivedAt ? "Archived" : "Active"}</Badge>
              }
            >
              <CardTitle>{p.name}</CardTitle>
              <CardDescription>
                Place label: {p.siteLabel} · {formatCount(p.projectCount)} project(s) · {formatCount(p.kpiCount)} KPI(s) · {formatCount(p.milestoneCount)} milestone(s)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {p.description ? <p className="text-sm text-ink-2">{p.description}</p> : null}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => void openRollup(p.id)}>
                  <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                  Roll-up
                </Button>
                {canManage ? (
                  <Button size="sm" variant="outline" onClick={() => void toggleArchive(p)}>
                    {p.archivedAt ? <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> : <Archive className="h-3.5 w-3.5" aria-hidden="true" />}
                    {p.archivedAt ? "Restore" : "Archive"}
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {loadingRollup ? (
        <Card><CardContent className="py-6 text-sm text-ink-3">Loading programme roll-up…</CardContent></Card>
      ) : rollup ? (
        <Card className="border-brand/40">
          <CardHeader
            actions={
              <Button size="sm" variant="outline" onClick={() => setRollup(null)}>
                <X className="h-4 w-4" aria-hidden="true" /> Close
              </Button>
            }
          >
            <CardTitle>{rollup.program.name} — Roll-up</CardTitle>
            <CardDescription>
              {formatCount(rollup.projects.length)} projects · {formatCount(rollup.siteCount)} sites · States: {rollup.states.join(", ") || "—"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {rollup.money.length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-3">
                {rollup.money.map((m) => (
                  <div key={m.currency} className="rounded-lg border border-line p-3 text-sm">
                    <p className="text-xs text-ink-3">Money ({m.currency})</p>
                    <p className="figures mt-1 font-semibold text-ink">
                      Allocated {m.allocated} · Received {m.received} · Spent {m.spent}
                    </p>
                  </div>
                ))}
              </div>
            ) : null}

            {rollup.kpis.length > 0 ? (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-ink">Approved KPI totals</h3>
                {rollup.kpis.map((k) => (
                  <div key={`${k.name}-${k.unit}`} className="flex justify-between rounded-lg border border-line px-3 py-2 text-sm">
                    <span>{k.name} ({k.projectCount} project(s))</span>
                    <span className="figures font-semibold text-brand-ink">
                      {k.achieved} / {k.target} {k.unit}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
