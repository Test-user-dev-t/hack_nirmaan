"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Check, Clock3, UserPlus, X } from "lucide-react";
import { formatDate, type ProjectListItem, type SiteRow } from "@nirman/shared";
import { LabelledField } from "@/components/submissions/labelled-field";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { apiGet, apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import type { AccountRequestDto } from "@/lib/api-types/account-requests";
import { accountRequestInput, emptyAccountRequest, type AccountRequestDraft } from "./account-request-input";
import { LoadProblem } from "./load-problem";

const statuses = {
  PENDING: { label: "Pending", variant: "warning", icon: Clock3 },
  APPROVED: { label: "Approved", variant: "success", icon: Check },
  REJECTED: { label: "Rejected", variant: "danger", icon: X },
} as const;

type SitesResult = { projectId: string; sites: SiteRow[]; problem?: string };

const unavailableMessage = "Could not load sites for this project.";

export function FieldAccountRequests({
  projects,
  initial,
  projectsProblem,
  historyProblem,
}: {
  projects: ProjectListItem[];
  initial: AccountRequestDto[];
  projectsProblem?: string;
  historyProblem?: string;
}) {
  const [items, setItems] = useState(initial);
  const [created, setCreated] = useState("");
  const [draft, setDraft] = useState(emptyAccountRequest);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState("");
  const [saving, setSaving] = useState(false);
  const [siteResult, setSiteResult] = useState<SitesResult>();
  const [siteReload, setSiteReload] = useState(0);
  const sending = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const { projectId } = draft;
  const selectedSites = siteResult?.projectId === projectId ? siteResult : undefined;
  const loadingSites = Boolean(projectId && !selectedSites);
  const sites = selectedSites?.sites ?? [];

  useEffect(() => {
    if (!projectId) return;
    let current = true;
    apiGet<{ sites: SiteRow[] }>(`/api/projects/${encodeURIComponent(projectId)}/sites`)
      .then(({ sites }) => {
        if (current) setSiteResult({ projectId, sites: sites.filter((site) => !site.archivedAt) });
      })
      .catch((error: unknown) => {
        if (!current) return;
        const problem = error instanceof ApiRequestError && [401, 403].includes(error.status)
          ? error.message
          : unavailableMessage;
        setSiteResult({ projectId, sites: [], problem });
      });
    return () => { current = false; };
  }, [projectId, siteReload]);

  function update(field: keyof AccountRequestDraft, value: string) {
    if (field === "projectId") setSiteResult(undefined);
    setDraft((previous) => ({ ...previous, ...(field === "projectId" ? { siteId: "" } : {}), [field]: value }));
    setErrors((previous) => ({ ...previous, ...(field === "projectId" ? { siteId: "" } : {}), [field]: "" }));
    setProblem("");
    setCreated("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    setCreated("");
    setProblem("");
    const parsed = accountRequestInput.safeParse(draft);
    if (!parsed.success) {
      const issues = Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join("."), issue.message]));
      setErrors(issues);
      const field = parsed.error.issues[0]?.path[0];
      if (field) form.current?.querySelector<HTMLElement>(`#account-${String(field)}:enabled`)?.focus();
      return;
    }
    if (!sites.some(({ id }) => id === parsed.data.siteId)) {
      setErrors({ siteId: "Choose an active site of this project." });
      return;
    }
    setErrors({});
    sending.current = true;
    setSaving(true);
    try {
      const item = await apiPost<AccountRequestDto>("/api/account-requests", parsed.data);
      setItems((previous) => [item, ...previous.filter(({ id }) => id !== item.id)]);
      setDraft(emptyAccountRequest);
      setSiteResult(undefined);
      setCreated(`Account request for ${item.fullName} sent to Admin.`);
    } catch (error) {
      if (error instanceof ApiRequestError) {
        setErrors(error.fieldErrors);
        setProblem(error.status === 404 ? "The account request could not be saved. Reload the page and try again." : error.message);
      } else {
        setProblem("Could not send the request. Check your connection and try again.");
      }
    } finally {
      sending.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <Card className="min-w-0 shadow-none">
        <CardHeader>
          <CardTitle>New field staff account request</CardTitle>
          <CardDescription>Admin reviews each request and creates the login if approved.</CardDescription>
        </CardHeader>
        <CardContent>
          {projectsProblem ? <LoadProblem problem={projectsProblem} /> : projects.length === 0 ? (
            <EmptyState icon={UserPlus} title="No projects available" description="You can request a field staff login once you join a project." />
          ) : (
            <form ref={form} onSubmit={submit} noValidate className="space-y-4">
              <fieldset disabled={saving} className="min-w-0 space-y-4">
                <legend className="sr-only">Field staff account details</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  <LabelledField id="account-projectId" label="Project" error={errors.projectId}>
                    {(props) => (
                      <NativeSelect {...props} required value={projectId} onChange={(event) => update("projectId", event.target.value)}>
                        <option value="">Select a project</option>
                        {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
                      </NativeSelect>
                    )}
                  </LabelledField>
                  <LabelledField
                    id="account-siteId"
                    label="Site"
                    error={errors.siteId}
                    hint={projectId && selectedSites && !selectedSites.problem && sites.length === 0 ? "This project has no active sites." : undefined}
                  >
                    {(props) => (
                      <NativeSelect {...props} required disabled={sites.length === 0} value={draft.siteId} onChange={(event) => update("siteId", event.target.value)}>
                        <option value="">{loadingSites ? "Loading sites…" : projectId ? "Select a site" : "Choose a project first"}</option>
                        {sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}
                      </NativeSelect>
                    )}
                  </LabelledField>
                </div>
                {loadingSites ? <p role="status" className="sr-only">Loading sites</p> : null}
                {selectedSites?.problem ? (
                  <Alert variant="error" role="alert">
                    <p>{selectedSites.problem}</p>
                    {selectedSites.problem === unavailableMessage ? (
                      <Button type="button" variant="outline" size="sm" onClick={() => { setSiteResult(undefined); setSiteReload((n) => n + 1); }}>
                        Retry sites
                      </Button>
                    ) : null}
                  </Alert>
                ) : null}
                <LabelledField id="account-fullName" label="Full name" error={errors.fullName}>
                  {(props) => <Input {...props} required maxLength={120} value={draft.fullName} onChange={(event) => update("fullName", event.target.value)} />}
                </LabelledField>
                <div className="grid gap-4 sm:grid-cols-2">
                  <LabelledField id="account-email" label="Email" error={errors.email}>
                    {(props) => <Input {...props} type="email" required value={draft.email} onChange={(event) => update("email", event.target.value)} />}
                  </LabelledField>
                  <LabelledField id="account-phone" label="Phone (optional)" error={errors.phone}>
                    {(props) => <Input {...props} type="tel" value={draft.phone} onChange={(event) => update("phone", event.target.value)} />}
                  </LabelledField>
                </div>
                <LabelledField id="account-reason" label="Reason" error={errors.reason}>
                  {(props) => <Textarea {...props} required rows={4} value={draft.reason} onChange={(event) => update("reason", event.target.value)} />}
                </LabelledField>
              </fieldset>
              {problem ? <Alert variant="error" role="alert">{problem}</Alert> : null}
              {created ? <Alert variant="success" role="status">{created}</Alert> : null}
              <Button type="submit" loading={saving} disabled={Boolean(projectId && sites.length === 0)}>Send request to Admin</Button>
            </form>
          )}
        </CardContent>
      </Card>
      <Card className="min-w-0 shadow-none">
        <CardHeader><CardTitle>Request history</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {historyProblem ? <LoadProblem problem={historyProblem} /> : null}
          {items.length ? (
            <ul className="divide-y divide-border">
              {items.map((item) => {
                const status = statuses[item.status];
                return (
                  <li key={item.id} className="min-w-0 space-y-2 py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="break-words text-sm font-semibold">{item.fullName}</h3>
                        <p className="break-words text-sm text-muted-foreground">{item.projectName} · {item.siteName}</p>
                      </div>
                      <Badge variant={status.variant}><status.icon aria-hidden="true" /> {status.label}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">Requested {formatDate(item.createdAt)}</p>
                    <p className="whitespace-pre-wrap break-words text-sm">{item.reason}</p>
                    {item.decision ? (
                      <div className="rounded-lg border border-border bg-muted p-3 text-sm">
                        <p className="break-words font-medium">{item.decision.by.name} · {formatDate(item.decision.at)}</p>
                        <p className="whitespace-pre-wrap break-words text-muted-foreground">{item.decision.note}</p>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : !historyProblem ? (
            <EmptyState icon={UserPlus} title="No requests yet" description="Requests you send and Admin’s decisions will appear here." />
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
