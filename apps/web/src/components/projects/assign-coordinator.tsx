"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { ProjectMemberCandidatesResponse } from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerTrigger } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { toast } from "@/components/ui/toast";
import { apiGet, apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";

function AssignmentForm({ projectId, siteId, onSaved }: {
  projectId: string;
  siteId: string;
  onSaved: () => void;
}) {
  const id = useId();
  const base = `/api/projects/${projectId}/members`;
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState<string | null>(null);
  const [result, setResult] = useState<ProjectMemberCandidatesResponse>();
  const [userId, setUserId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ role: "FIELD", q: query });
    if (cursor) params.set("cursor", cursor);
    const timer = setTimeout(() => {
      apiGet<ProjectMemberCandidatesResponse>(`${base}/candidates?${params}`).then((response) => {
        if (active) setResult(response);
      }).catch((problem: unknown) => {
        if (active) setError(problem instanceof ApiRequestError ? problem.message : "Could not load coordinators.");
      });
    }, 200);
    return () => { active = false; clearTimeout(timer); };
  }, [base, query, cursor]);

  async function assign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await apiPost(base, { userId, siteId, role: "FIELD" });
      toast.success("Field coordinator assigned");
      onSaved();
    } catch (problem) {
      setError(problem instanceof ApiRequestError ? problem.message : "Could not assign the coordinator. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={assign} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-search`}>Find a coordinator by name or email</Label>
        <Input id={`${id}-search`} type="search" value={query} maxLength={100} disabled={saving} onChange={(event) => {
          setQuery(event.target.value);
          setCursor(null);
          setResult(undefined);
          setUserId("");
          setError("");
        }} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-person`}>Field coordinator</Label>
        <NativeSelect id={`${id}-person`} value={userId} required disabled={saving || !result?.candidates.length}
          onChange={(event) => setUserId(event.target.value)}>
          <option value="">Choose a person</option>
          {result?.candidates.map((person) => <option key={person.id} value={person.id}>{person.name} ({person.email})</option>)}
        </NativeSelect>
        {!result && !error ? <p className="text-sm text-slate-600" role="status">Loading coordinators…</p> : null}
        {result?.candidates.length === 0 ? <p className="text-sm text-slate-600" role="status">No available coordinators match this search.</p> : null}
      </div>
      {result?.page.nextCursor ? (
        <Button type="button" variant="outline" disabled={saving} onClick={() => {
          setCursor(result.page.nextCursor);
          setResult(undefined);
          setUserId("");
          setError("");
        }}>Next coordinators</Button>
      ) : null}
      {error ? <Alert variant="error" role="alert">{error}</Alert> : null}
      <Button type="submit" disabled={!userId} loading={saving}>Assign coordinator</Button>
    </form>
  );
}

export function AssignCoordinator({ projectId, site, onAssigned }: {
  projectId: string;
  site: { id: string; name: string };
  onAssigned?: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [assigned, setAssigned] = useState(false);
  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <Button type="button" size="sm" variant="outline" className="min-h-11" disabled={assigned}
          aria-label={assigned ? undefined : `Assign coordinator · ${site.name}`}>
          {assigned ? "Coordinator assigned" : "Assign coordinator"}
        </Button>
      </DrawerTrigger>
      <DrawerContent title={`Assign coordinator · ${site.name}`} description="Choose a field coordinator for this site.">
        <AssignmentForm projectId={projectId} siteId={site.id} onSaved={() => {
          setOpen(false);
          setAssigned(true);
          onAssigned?.();
          router.refresh();
        }} />
      </DrawerContent>
    </Drawer>
  );
}
