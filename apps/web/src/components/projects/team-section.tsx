"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MapPin, Trash2, UserPlus, Users } from "lucide-react";
import {
  PROJECT_ROLE_LABELS,
  MANAGER_ROLES,
  type ProjectRole,
  type AddProjectMemberInput,
  type PageInfo,
  type ProjectDetail,
  type ProjectMemberCandidateDto,
  type ProjectMemberCandidatesResponse,
  type ProjectMemberDto,
  type SiteRow,
} from "@nirman/shared";
import { apiDelete, apiGet, apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";

import { toast } from "@/components/ui/toast";

/** Project Team Management backed by GET/POST/DELETE /api/projects/:id/members. */
export function TeamSection({
  project,
  canEditMembers = false,
  isOps = false,
}: {
  project: ProjectDetail;
  canEditMembers?: boolean;
  isManager?: boolean;
  isAdmin?: boolean;
  isOps?: boolean;
}) {
  const router = useRouter();
  const [members, setMembers] = useState<ProjectMemberDto[] | null>(null);
  const [listError, setListError] = useState("");
  const [listAttempt, setListAttempt] = useState(0);
  const [assignOpen, setAssignOpen] = useState(false);
  const [removing, setRemoving] = useState<ProjectMemberDto | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [removeError, setRemoveError] = useState("");
  const [siteStatus, setSiteStatus] = useState<"loading" | "ready" | "error">("loading");
  const [siteAttempt, setSiteAttempt] = useState(0);
  const [candidates, setCandidates] = useState<ProjectMemberCandidateDto[]>([]);
  const [candidateRequest, setCandidateRequest] = useState<{ q: string; cursor: string | null }>({ q: "", cursor: null });
  const [candidateStatus, setCandidateStatus] = useState<"loading" | "ready" | "error">("loading");
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [sites, setSites] = useState<SiteRow[]>([]);
  const [userId, setUserId] = useState("");
  const [role, setRole] = useState<AddProjectMemberInput["role"]>(isOps ? "FIELD" : "OPS_MANAGER");
  const [siteId, setSiteId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const personSelect = useRef<HTMLSelectElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    apiGet<{ members: ProjectMemberDto[] }>(`/api/projects/${project.id}/members`)
      .then((res) => {
        if (active) setMembers(res.members);
      })
      .catch((err: unknown) => {
        if (active) setListError(err instanceof ApiRequestError && err.status === 403 ? "You can’t view this project team." : "Could not load the project team.");
      });

    return () => {
      active = false;
    };
  }, [project.id, listAttempt]);

  useEffect(() => {
    if (!assignOpen || role !== "FIELD") return;
    let active = true;
    async function loadSites(): Promise<void> {
      const siteOptions: SiteRow[] = [];
      let cursor: string | null = null;
      do {
        const params = new URLSearchParams({ limit: "100" });
        if (cursor) params.set("cursor", cursor);
        const result: { sites: SiteRow[]; page: PageInfo } = await apiGet(`/api/projects/${project.id}/sites?${params}`);
        siteOptions.push(...result.sites.filter((site) => !site.archivedAt));
        cursor = result.page.nextCursor;
      } while (active && cursor);
      if (active) {
        setSites(siteOptions);
        setSiteStatus("ready");
      }
    }
    void loadSites().catch(() => {
      if (active) setSiteStatus("error");
    });
    return () => { active = false; };
  }, [assignOpen, project.id, role, siteAttempt]);

  useEffect(() => {
    if (!assignOpen) return;
    let active = true;
    const { q, cursor } = candidateRequest;
    const params = new URLSearchParams({ role, q });
    if (cursor) params.set("cursor", cursor);

    const timer = window.setTimeout(() => {
      apiGet<ProjectMemberCandidatesResponse>(`/api/projects/${project.id}/members/candidates?${params}`)
        .then(({ candidates: rows, page }) => {
          if (!active) return;
          setCandidates((previous) => (cursor ? [...previous, ...rows] : rows));
          setNextCursor(page.nextCursor);
          setCandidateStatus("ready");
        })
        .catch(() => {
          if (active) setCandidateStatus("error");
        });
    }, cursor ? 0 : 200);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [assignOpen, project.id, role, candidateRequest]);

  function requestCandidates(q?: string, cursor: string | null = null): void {
    if (!cursor) {
      setUserId("");
      setCandidates([]);
      setNextCursor(null);
    }
    setCandidateStatus("loading");
    setCandidateRequest((previous) => ({ q: q ?? previous.q, cursor }));
  }

  async function addMember(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setError(null);
    if (!userId) {
      setError("Choose a person to add.");
      return;
    }
    setSaving(true);
    try {
      await apiPost(`/api/projects/${project.id}/members`, {
        userId,
        role,
        siteId: role === "FIELD" ? siteId || null : null,
      });
      toast.success("Team member added to project.");
      setAssignOpen(false);
      setSiteId("");
      setListError("");
      setListAttempt((value) => value + 1);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not add member.");
    } finally {
      setSaving(false);
    }
  }

  async function removeMember(member: ProjectMemberDto): Promise<void> {
    setRemoveError("");
    setRemoveBusy(true);
    try {
      await apiDelete(`/api/projects/${project.id}/members/${member.id}`);
      toast.success(`${member.name} removed from project.`);
      setMembers((previous) => previous?.filter((item) => item.id !== member.id) ?? null);
      setRemoving(null);
      router.refresh();
    } catch (err) {
      setRemoveError(err instanceof ApiRequestError ? err.message : "Could not remove member.");
    } finally {
      setRemoveBusy(false);
    }
  }

  const assignment = (
    <Drawer open={assignOpen} onOpenChange={(open) => { if (!saving) setAssignOpen(open); }}>
      <DrawerContent title="Assign member" description={isOps
        ? "Operations managers can only assign field coordinators to a site."
        : "Give someone a project role. Field coordinators also need a site."}>
        <form onSubmit={addMember} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="member-role">Project role</Label>
            <NativeSelect
              id="member-role"
              value={role}
              disabled={saving}
              onChange={(e) => {
                setRole(e.target.value as typeof role);
                setSiteStatus("loading");
                setSiteId("");
                setError(null);
                requestCandidates("");
              }}
            >
              {!isOps ? (
                <>
                  <option value="PARTNERSHIP_MANAGER">Partnership manager</option>
                  <option value="OPS_MANAGER">Operations manager</option>
                </>
              ) : null}
              <option value="FIELD">Field coordinator (site-scoped)</option>
            </NativeSelect>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="member-search">Search people</Label>
            <Input
              ref={searchInput}
              id="member-search"
              type="search"
              className="placeholder:text-slate-600"
              placeholder="Name or email"
              maxLength={100}
              value={candidateRequest.q}
              disabled={saving}
              onChange={(e) => requestCandidates(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="member-user">Person</Label>
            <NativeSelect
              ref={personSelect}
              id="member-user"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              disabled={saving || candidates.length === 0}
              aria-describedby="member-candidate-status"
              required
            >
              <option value="">Choose a person</option>
              {candidates.map(({ id, name, email }) => (
                <option key={id} value={id}>{name} ({email})</option>
              ))}
            </NativeSelect>
            <p id="member-candidate-status" role="status" className="text-xs text-slate-600">
              {candidateStatus === "loading" && "Loading people…"}
              {candidateStatus === "error" && "Could not load people."}
              {candidateStatus === "ready" && candidates.length === 0 && "No eligible people found."}
            </p>
            {candidateStatus === "error" ? (
              <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => {
                requestCandidates(candidateRequest.q, candidateRequest.cursor);
                searchInput.current?.focus();
              }}>
                Try again
              </Button>
            ) : nextCursor && candidateStatus === "ready" ? (
              <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => {
                requestCandidates(candidateRequest.q, nextCursor);
                personSelect.current?.focus();
              }}>
                Load more people
              </Button>
            ) : null}
          </div>
          {role === "FIELD" ? (
            <div className="space-y-1.5">
              <Label htmlFor="member-site">Site</Label>
              <NativeSelect id="member-site" value={siteId} onChange={(e) => setSiteId(e.target.value)} disabled={saving || siteStatus !== "ready" || sites.length === 0} required>
                <option value="">Choose a site</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </NativeSelect>
              {siteStatus === "loading" ? <p role="status" className="text-sm text-slate-600">Loading sites…</p> : null}
              {siteStatus === "ready" && !sites.length ? <p className="text-sm text-slate-600">Add an active site on the Milestones tab first.</p> : null}
              {siteStatus === "error" ? (
                <Alert variant="error" role="alert" title="Could not load sites.">
                  <Button type="button" size="sm" variant="outline" onClick={() => {
                    setSiteStatus("loading");
                    setSiteAttempt((value) => value + 1);
                  }}>Try again</Button>
                </Alert>
              ) : null}
            </div>
          ) : null}
          {error ? <p role="alert" className="text-xs text-red-700">{error}</p> : null}
          <Button type="submit" className="w-full" loading={saving} disabled={!userId || (role === "FIELD" && (siteStatus !== "ready" || !siteId))}>
            <UserPlus aria-hidden="true" /> Add to project
          </Button>
        </form>
      </DrawerContent>
    </Drawer>
  );

  const roles: ProjectRole[] = ["PARTNERSHIP_MANAGER", "OPS_MANAGER", "FIELD", "VIEWER"];
  const roleGroups = roles.map((projectRole) => {
    const people = members?.filter((member) => member.projectRole === projectRole) ?? [];
    const bySite = new Map<string, { name: string; members: ProjectMemberDto[] }>();
    for (const member of people) {
      const key = member.siteId ?? "";
      const site = bySite.get(key) ?? { name: member.siteName ?? "No site assigned", members: [] };
      site.members.push(member);
      bySite.set(key, site);
    }
    return { projectRole, people, sites: [...bySite.values()].sort((a, b) => a.name.localeCompare(b.name)) };
  }).filter(({ people }) => people.length > 0);
  const managerCount = members?.filter((member) => member.projectRole === "PARTNERSHIP_MANAGER" &&
    !member.disabledAt && MANAGER_ROLES.includes(member.orgRole)).length ?? 0;

  function memberCards(people: ProjectMemberDto[]) {
    return (
      <ul className="grid gap-3 xl:grid-cols-2">
        {people.map((member) => (
          <li key={member.id}>
            <Card className="flex h-full flex-wrap items-start justify-between gap-3 p-4">
              <div className="flex min-w-0 items-start gap-3">
                <Avatar name={member.name} size="lg" />
                <div className="min-w-0 text-sm">
                  <p className="break-words font-semibold text-slate-900">{member.name}</p>
                  <p className="break-all text-slate-600">{member.email}</p>
                  {member.disabledAt ? <Badge className="mt-1" variant="danger">Disabled</Badge> : null}
                </div>
              </div>
              {canEditMembers && (!isOps || member.projectRole === "FIELD") && member.projectRole !== "VIEWER" ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label={`Remove ${member.name}`}
                  onClick={() => {
                    setRemoveError("");
                    setRemoving(member);
                  }}
                >
                  <Trash2 aria-hidden="true" /> Remove
                </Button>
              ) : null}
            </Card>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <section aria-label="Team" className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Project team</h2>
          {isOps ? <p className="mt-1 text-sm text-slate-600">Operations managers can only add or remove field coordinators.</p> : null}
        </div>
        {canEditMembers ? (
          <Button onClick={() => {
            setError(null);
            setSiteStatus("loading");
            setSiteId("");
            requestCandidates("");
            setAssignOpen(true);
          }}><UserPlus aria-hidden="true" /> Assign member</Button>
        ) : null}
      </div>
      {listError ? (
        <Alert role="alert" variant="error" title={listError}>
          <Button size="sm" variant="outline" onClick={() => {
            setListError("");
            setListAttempt((value) => value + 1);
          }}>Try again</Button>
        </Alert>
      ) : members === null ? (
        <p role="status" className="text-sm text-slate-600">Loading project team…</p>
      ) : !members.length ? (
        <EmptyState icon={Users} title="No project members yet" description="Assign a team member to give them access to this project." />
      ) : roleGroups.map(({ projectRole, people, sites }) => (
        <section className="space-y-3" key={projectRole} aria-labelledby={`team-${projectRole}`}>
          <h3 id={`team-${projectRole}`} className="font-semibold text-slate-900">
            {projectRole === "FIELD" ? "Field coordinators by site" : PROJECT_ROLE_LABELS[projectRole]} ({people.length})
          </h3>
          {projectRole === "PARTNERSHIP_MANAGER" && managerCount <= 1 ? (
            <Alert variant="warning" title="Keep at least one active Partnership Manager.">
              Add another Partnership Manager before removing the last one.
            </Alert>
          ) : null}
          {projectRole === "VIEWER" ? <p className="text-sm text-slate-600">These older assignments no longer grant access.</p> : null}
          {projectRole === "FIELD" ? sites.map((site) => (
            <div key={site.name} className="space-y-2">
              <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-700"><MapPin className="size-4" aria-hidden="true" /> {site.name}</h4>
              {memberCards(site.members)}
            </div>
          )) : memberCards(people)}
        </section>
      ))}
      {assignment}
      <Drawer open={removing !== null} onOpenChange={(open) => { if (!open && !removeBusy) setRemoving(null); }}>
        {removing ? (
          <DrawerContent title={`Remove ${removing.name}?`} description={`This removes their assignment on ${project.code}.`}>
            {removeError ? <Alert role="alert" variant="error" title={removeError}>
              {removing.projectRole === "PARTNERSHIP_MANAGER" && removeError.includes("must keep") ? "Assign another Partnership Manager first." : null}
            </Alert> : null}
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <Button variant="ghost" disabled={removeBusy} onClick={() => setRemoving(null)}>Cancel</Button>
              <Button variant="destructive" loading={removeBusy} onClick={() => void removeMember(removing)}>Remove member</Button>
            </div>
          </DrawerContent>
        ) : null}
      </Drawer>
    </section>
  );
}
