"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MapPin, Trash2, UserPlus, Users } from "lucide-react";
import {
  PROJECT_ROLE_LABELS,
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { SplitLayout } from "@/components/ui/split-layout";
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
  const [members, setMembers] = useState<ProjectMemberDto[]>([]);
  const [loading, setLoading] = useState(true);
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
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [project.id]);

  useEffect(() => {
    if (!canEditMembers || role !== "FIELD") return;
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
      if (active) setSites(siteOptions);
    }
    void loadSites().catch(() => {
      if (active) setError("Could not load sites.");
    });
    return () => { active = false; };
  }, [canEditMembers, project.id, role]);

  useEffect(() => {
    if (!canEditMembers) return;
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
  }, [canEditMembers, project.id, role, candidateRequest]);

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
      requestCandidates();
      setSiteId("");
      const updated = await apiGet<{ members: ProjectMemberDto[] }>(`/api/projects/${project.id}/members`);
      setMembers(updated.members);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not add member.");
    } finally {
      setSaving(false);
    }
  }

  async function removeMember(member: ProjectMemberDto): Promise<void> {
    setError(null);
    try {
      await apiDelete(`/api/projects/${project.id}/members/${member.id}`);
      toast.success(`${member.name} removed from project.`);
      setMembers((prev) => prev.filter((m) => m.id !== member.id));
      requestCandidates();
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not remove member.");
    }
  }

  const aside = canEditMembers ? (
    <Card>
      <CardHeader>
        <CardTitle>Assign member</CardTitle>
        <CardDescription>
          {isOps ? "Operations managers can assign field coordinators to a site." : "Assign staff project roles or site-scoped field coordinators."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={addMember} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="member-role">Project role</Label>
            <NativeSelect
              id="member-role"
              value={role}
              disabled={saving}
              onChange={(e) => {
                setRole(e.target.value as typeof role);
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
              <NativeSelect id="member-site" value={siteId} onChange={(e) => setSiteId(e.target.value)} disabled={saving} required>
                <option value="">Choose site...</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </NativeSelect>
            </div>
          ) : null}
          {error ? <p role="alert" className="text-xs text-red-700">{error}</p> : null}
          <Button type="submit" className="w-full" loading={saving} disabled={!userId || (role === "FIELD" && !siteId)}>
            <UserPlus aria-hidden="true" /> Add to project
          </Button>
        </form>
      </CardContent>
    </Card>
  ) : null;

  const displayList = members.length > 0 ? members : project.members.map((m) => ({
    id: m.id,
    projectId: project.id,
    userId: m.id,
    name: m.name,
    email: m.email,
    orgRole: "ops" as const,
    projectRole: m.role,
    siteId: null,
    siteName: null,
    disabledAt: null,
    createdAt: "",
  }));

  return (
    <SplitLayout aside={aside} jumpLabel="Assign member">
      <section aria-label="Team" className="space-y-3">
        <p className="text-sm text-slate-500">
          Only active members listed here (and System Admins) can access {project.code}.
        </p>
        {loading && displayList.length === 0 ? (
          <p className="text-sm text-slate-500">Loading project members...</p>
        ) : displayList.length === 0 ? (
          <EmptyState icon={Users} title="No members yet" description="Only members can see and work on this project." />
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {displayList.map((member) => (
              <li key={member.id}>
                <Card className="flex items-center justify-between gap-3 p-4">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <Avatar name={member.name} size="lg" />
                    <div className="min-w-0 text-sm">
                      <p className="truncate font-medium text-slate-900">{member.name}</p>
                      <p className="truncate text-slate-500">{member.email}</p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <Badge variant="secondary">{PROJECT_ROLE_LABELS[member.projectRole]}</Badge>
                        {member.siteName ? (
                          <Badge variant="outline"><MapPin aria-hidden="true" /> {member.siteName}</Badge>
                        ) : null}
                        {member.disabledAt ? <Badge variant="danger">Suspended</Badge> : null}
                      </div>
                    </div>
                  </div>
                  {canEditMembers && (!isOps || member.projectRole === "FIELD") && members.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => void removeMember(member)}
                      aria-label={`Remove ${member.name}`}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  ) : null}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </SplitLayout>
  );
}
