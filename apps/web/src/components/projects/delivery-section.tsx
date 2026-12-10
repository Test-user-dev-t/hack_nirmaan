"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, Columns3, List, ListTodo, MapPin, Plus } from "lucide-react";
import { formatDate, type ActivityRow, type ProjectDetail, type SiteRow } from "@nirman/shared";
import { apiGet, apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { ViewSwitcher } from "@/components/ui/view-switcher";
import { toast } from "@/components/ui/toast";
import { AssignCoordinator } from "./assign-coordinator";
import { loadDelivery } from "./delivery-data";

/** Delivery setup: manage Sites and Milestone Activities via /api/projects/:id/sites & activities. */
export function DeliverySection({
  project,
  canSetup,
  canSubmit,
  data,
}: {
  project: ProjectDetail;
  canSetup: boolean;
  canSubmit: boolean;
  data: { sites: SiteRow[]; activities: ActivityRow[] };
}) {
  const router = useRouter();
  const [delivery, setDelivery] = useState(data);
  const [loadError, setLoadError] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [actView, setActView] = useState<"list" | "board">("list");
  const [siteDrawer, setSiteDrawer] = useState(false);
  const [actDrawer, setActDrawer] = useState(false);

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

  async function reload(): Promise<void> {
    setLoadError("");
    try {
      setDelivery(await loadDelivery(project.id, apiGet));
    } catch {
      setLoadError("Could not refresh sites and activities.");
    }
  }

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
      setSiteDrawer(false);
      toast.success("Site added.");
      await reload();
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
      await reload();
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
      setActDrawer(false);
      toast.success("Activity added.");
      await reload();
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
      await reload();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not update activity.");
    }
  }

  const activeSites = delivery.sites.filter((site) => !site.archivedAt);
  const sites = showArchived ? delivery.sites : activeSites;
  const activities = delivery.activities.filter((activity) => showArchived || !activity.archivedAt);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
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

      {loadError ? <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-red-700">{loadError}<Button type="button" variant="outline" onClick={() => void reload()}>Try again</Button></div> : null}
      {error ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p> : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card id="project-sites" className="scroll-mt-24">
          <CardHeader
            actions={
              canSetup ? (
                <Button type="button" size="sm" variant="outline" onClick={() => setSiteDrawer(true)}>
                  <Plus aria-hidden="true" /> Add site
                </Button>
              ) : undefined
            }
          >
            <CardTitle>Sites ({sites.length})</CardTitle>
            <CardDescription>Schools, training centres, or community hubs where work takes place.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {sites.length === 0 ? (
              <p className="text-sm text-slate-600">No sites added yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {sites.map((s) => (
                  <li id={`site-${s.id}`} key={s.id} className="flex flex-wrap items-start justify-between gap-3 px-3.5 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900">
                        <MapPin className="mr-1 inline h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                        {s.name}
                      </p>
                      <p className="text-xs text-slate-600">
                        {[s.district, s.state].filter(Boolean).join(", ") || "Location not set"}
                        {s.coordinators.length > 0 ? ` · ${s.coordinators.map((c) => c.name).join(", ")}` : " · No coordinator"}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {canSetup && !s.archivedAt && s.coordinators.length === 0 ? <AssignCoordinator projectId={project.id} site={s} onAssigned={() => void reload()} /> : null}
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
          </CardContent>
        </Card>

        <Card id="project-activities" className="scroll-mt-24">
          <CardHeader
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <ViewSwitcher<"list" | "board">
                  label="Activities layout"
                  value={actView}
                  onChange={setActView}
                  options={[
                    { value: "list", label: "List", icon: List },
                    { value: "board", label: "Board", icon: Columns3 },
                  ]}
                />
                {canSetup && project.milestones.length > 0 ? (
                  <Button type="button" size="sm" variant="outline" onClick={() => setActDrawer(true)}>
                    <Plus aria-hidden="true" /> Add activity
                  </Button>
                ) : null}
              </div>
            }
          >
            <CardTitle>Activities ({activities.length})</CardTitle>
            <CardDescription>Deliverables tracked per milestone and site.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {activities.length === 0 ? (
              <p className="text-sm text-slate-600">No activities added yet.</p>
            ) : actView === "list" ? (
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {activities.map((a) => (
                  <li key={a.id} id={`activity-${a.id}`} className="flex scroll-mt-24 target:bg-blue-50 flex-wrap items-start justify-between gap-3 px-3.5 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900">
                        <ListTodo className="mr-1 inline h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                        {a.title}
                      </p>
                      <p className="text-xs text-slate-600">
                        {a.siteName ?? "Whole project"}
                        {a.dueDate ? ` · Due ${formatDate(a.dueDate)}` : ""}
                        {a.expectedEvidence ? ` · Evidence: ${a.expectedEvidence}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {a.archivedAt ? <Badge variant="secondary">Archived</Badge> : null}
                      {!a.archivedAt && canSubmit ? <Link href={`/projects/${project.id}?tab=progress#submit`} className="inline-flex min-h-11 items-center text-sm font-medium text-blue-700 underline">Record progress</Link> : null}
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
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {project.milestones.map((m) => {
                  const group = activities.filter((a) => a.milestoneId === m.id);
                  return (
                    <div key={m.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-semibold uppercase tracking-wide text-slate-700">{m.title}</p>
                        <Badge variant="outline">{group.length}</Badge>
                      </div>
                      {group.length === 0 ? (
                        <p className="text-xs text-slate-600">No activities under this milestone.</p>
                      ) : (
                        <ul className="space-y-2">
                          {group.map((a) => (
                            <li key={a.id} id={`activity-${a.id}`} className="scroll-mt-24 target:bg-blue-50 rounded-lg border border-slate-200 bg-white p-2.5 text-xs shadow-xs">
                              <div className="flex items-start justify-between gap-1.5">
                                <p className="font-medium text-slate-900">{a.title}</p>
                                {a.archivedAt ? <Badge variant="secondary">Archived</Badge> : null}
                              </div>
                              <p className="mt-1 text-slate-600">
                                {a.siteName ?? "Whole project"}
                                {a.dueDate ? ` · Due ${formatDate(a.dueDate)}` : ""}
                              </p>
                              {canSetup ? (
                                <button
                                  type="button"
                                  onClick={() => void toggleActivity(a)}
                                  className="mt-1.5 text-[11px] font-medium text-indigo-700 hover:underline"
                                >
                                  {a.archivedAt ? "Restore" : "Archive"}
                                </button>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Drawer open={siteDrawer} onOpenChange={setSiteDrawer}>
        <DrawerContent title="Add site" description="Add a school, skilling centre, or community hub.">
          <form onSubmit={addSite} className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="site-name">Site name</Label>
              <Input id="site-name" required value={siteName} onChange={(e) => setSiteName(e.target.value)} placeholder="ZPHS School" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="site-district">District</Label>
                <Input id="site-district" value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="Pune" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="site-state">State</Label>
                <Input id="site-state" value={stateName} onChange={(e) => setStateName(e.target.value)} placeholder="Maharashtra" />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setSiteDrawer(false)}>Cancel</Button>
              <Button type="submit" loading={busy}>Save site</Button>
            </div>
          </form>
        </DrawerContent>
      </Drawer>

      <Drawer open={actDrawer} onOpenChange={setActDrawer}>
        <DrawerContent title="Add activity" description="Attach a ground-level deliverable to a project milestone.">
          <form onSubmit={addActivity} className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="act-milestone">Milestone</Label>
              <NativeSelect id="act-milestone" value={milestoneId} onChange={(e) => setMilestoneId(e.target.value)}>
                {project.milestones.map((m) => (
                  <option key={m.id} value={m.id}>{m.title}</option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label htmlFor="act-site">Site (optional)</Label>
              <NativeSelect id="act-site" value={actSiteId} onChange={(e) => setActSiteId(e.target.value)}>
                <option value="">Whole project</option>
                {activeSites.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label htmlFor="act-title">Activity title</Label>
              <Input id="act-title" required value={actTitle} onChange={(e) => setActTitle(e.target.value)} placeholder="Install smart board" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="act-due">Due date</Label>
              <Input id="act-due" type="date" value={actDue} onChange={(e) => setActDue(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="act-evidence">Expected evidence (optional)</Label>
              <Input id="act-evidence" value={actEvidence} onChange={(e) => setActEvidence(e.target.value)} placeholder="Attendance sheet & classroom photo" />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setActDrawer(false)}>Cancel</Button>
              <Button type="submit" loading={busy}>Save activity</Button>
            </div>
          </form>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
