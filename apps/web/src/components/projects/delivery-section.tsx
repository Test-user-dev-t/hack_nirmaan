"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, ListTodo, MapPin, Plus } from "lucide-react";
import type { ActivityRow, ProjectDetail, SiteRow } from "@nirman/shared";
import { apiGet, apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { toast } from "@/components/ui/toast";

/** Delivery setup: manage Sites and Milestone Activities via /api/projects/:id/sites & activities. */
export function DeliverySection({
  project,
  canSetup,
}: {
  project: ProjectDetail;
  canSetup: boolean;
}) {
  const router = useRouter();
  const [sites, setSites] = useState<SiteRow[]>([]);
  const [activities, setActivities] = useState<ActivityRow[]>([]);
  const [showArchived, setShowArchived] = useState(false);

  const [siteName, setSiteName] = useState("");
  const [district, setDistrict] = useState("");
  const [stateName, setStateName] = useState("");

  const [milestoneId, setMilestoneId] = useState(project.milestones[0]?.id ?? "");
  const [actTitle, setActTitle] = useState("");
  const [actSiteId, setActSiteId] = useState("");
  const [actDue, setActDue] = useState("");
  const [actEvidence, setActEvidence] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reload(archived: boolean): Promise<void> {
    const q = archived ? "?archived=true" : "";
    const [s, a] = await Promise.all([
      apiGet<{ sites: SiteRow[] }>(`/api/projects/${project.id}/sites${q}`),
      apiGet<{ activities: ActivityRow[] }>(`/api/projects/${project.id}/activities${q}`),
    ]);
    setSites(s.sites);
    setActivities(a.activities);
  }

  useEffect(() => {
    void reload(showArchived).catch(() => {});
  }, [project.id, showArchived]); // eslint-disable-line react-hooks/exhaustive-deps

  async function addSite(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await apiPost(`/api/projects/${project.id}/sites`, {
        name: siteName,
        district: district || null,
        state: stateName || null,
      });
      setSiteName("");
      setDistrict("");
      setStateName("");
      toast.success("Site added.");
      await reload(showArchived);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not add site.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleSite(site: SiteRow): Promise<void> {
    setError(null);
    try {
      await apiPost(`/api/projects/${project.id}/sites/${site.id}/${site.archivedAt ? "restore" : "archive"}`, {});
      toast.success(site.archivedAt ? "Site restored." : "Site archived.");
      await reload(showArchived);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not update site.");
    }
  }

  async function addActivity(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!milestoneId) {
      setError("Add a milestone before creating activities.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await apiPost(`/api/projects/${project.id}/milestones/${milestoneId}/activities`, {
        title: actTitle,
        siteId: actSiteId || null,
        dueDate: actDue || null,
        expectedEvidence: actEvidence || null,
      });
      setActTitle("");
      setActDue("");
      setActEvidence("");
      toast.success("Activity added.");
      await reload(showArchived);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not add activity.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleActivity(act: ActivityRow): Promise<void> {
    setError(null);
    try {
      await apiPost(`/api/projects/${project.id}/activities/${act.id}/${act.archivedAt ? "restore" : "archive"}`, {});
      toast.success(act.archivedAt ? "Activity restored." : "Activity archived.");
      await reload(showArchived);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not update activity.");
    }
  }

  const activeSites = sites.filter((s) => !s.archivedAt);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">Sites and ground-level activities configured for this project.</p>
        <label className="flex items-center gap-2 text-xs text-slate-600">
          <input
            type="checkbox"
            className="h-4 w-4 accent-indigo-600"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
          />
          Show archived items
        </label>
      </div>

      {error ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p> : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Sites ({sites.length})</CardTitle>
            <CardDescription>Schools, training centres, or community hubs where work takes place.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {sites.length === 0 ? (
              <p className="text-sm text-slate-500">No sites added yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {sites.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900">
                        <MapPin className="mr-1 inline h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        {s.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {[s.district, s.state].filter(Boolean).join(", ") || "Location not set"}
                        {s.coordinators.length > 0 ? ` · ${s.coordinators.map((c) => c.name).join(", ")}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {s.archivedAt ? <Badge variant="secondary">Archived</Badge> : null}
                      {canSetup ? (
                        <Button type="button" variant="ghost" size="sm" onClick={() => void toggleSite(s)}>
                          {s.archivedAt ? <ArchiveRestore aria-hidden="true" /> : <Archive aria-hidden="true" />}
                          {s.archivedAt ? "Restore" : "Archive"}
                        </Button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {canSetup ? (
              <form onSubmit={addSite} className="space-y-3 border-t border-slate-100 pt-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Add site</p>
                <div className="grid gap-2 sm:grid-cols-3">
                  <div>
                    <Label htmlFor="site-name" className="text-xs">Site name</Label>
                    <Input id="site-name" required value={siteName} onChange={(e) => setSiteName(e.target.value)} placeholder="ZPHS School" />
                  </div>
                  <div>
                    <Label htmlFor="site-district" className="text-xs">District</Label>
                    <Input id="site-district" value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="Pune" />
                  </div>
                  <div>
                    <Label htmlFor="site-state" className="text-xs">State</Label>
                    <Input id="site-state" value={stateName} onChange={(e) => setStateName(e.target.value)} placeholder="Maharashtra" />
                  </div>
                </div>
                <Button type="submit" size="sm" loading={busy}>
                  <Plus aria-hidden="true" /> Add site
                </Button>
              </form>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Activities ({activities.length})</CardTitle>
            <CardDescription>Deliverables tracked per milestone and site.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {activities.length === 0 ? (
              <p className="text-sm text-slate-500">No activities added yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {activities.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900">
                        <ListTodo className="mr-1 inline h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        {a.title}
                      </p>
                      <p className="text-xs text-slate-500">
                        {a.siteName ?? "Whole project"}
                        {a.dueDate ? ` · Due ${a.dueDate}` : ""}
                        {a.expectedEvidence ? ` · Evidence: ${a.expectedEvidence}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {a.archivedAt ? <Badge variant="secondary">Archived</Badge> : null}
                      {canSetup ? (
                        <Button type="button" variant="ghost" size="sm" onClick={() => void toggleActivity(a)}>
                          {a.archivedAt ? <ArchiveRestore aria-hidden="true" /> : <Archive aria-hidden="true" />}
                          {a.archivedAt ? "Restore" : "Archive"}
                        </Button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {canSetup && project.milestones.length > 0 ? (
              <form onSubmit={addActivity} className="space-y-3 border-t border-slate-100 pt-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Add activity</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="act-milestone" className="text-xs">Milestone</Label>
                    <NativeSelect id="act-milestone" value={milestoneId} onChange={(e) => setMilestoneId(e.target.value)}>
                      {project.milestones.map((m) => (
                        <option key={m.id} value={m.id}>{m.title}</option>
                      ))}
                    </NativeSelect>
                  </div>
                  <div>
                    <Label htmlFor="act-site" className="text-xs">Site (optional)</Label>
                    <NativeSelect id="act-site" value={actSiteId} onChange={(e) => setActSiteId(e.target.value)}>
                      <option value="">Whole project</option>
                      {activeSites.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </NativeSelect>
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <Label htmlFor="act-title" className="text-xs">Activity title</Label>
                    <Input id="act-title" required value={actTitle} onChange={(e) => setActTitle(e.target.value)} placeholder="Install smart board" />
                  </div>
                  <div>
                    <Label htmlFor="act-due" className="text-xs">Due date</Label>
                    <Input id="act-due" type="date" value={actDue} onChange={(e) => setActDue(e.target.value)} />
                  </div>
                </div>
                <div>
                  <Label htmlFor="act-evidence" className="text-xs">Expected evidence (optional)</Label>
                  <Input id="act-evidence" value={actEvidence} onChange={(e) => setActEvidence(e.target.value)} placeholder="Attendance sheet & classroom photo" />
                </div>
                <Button type="submit" size="sm" loading={busy}>
                  <Plus aria-hidden="true" /> Add activity
                </Button>
              </form>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
