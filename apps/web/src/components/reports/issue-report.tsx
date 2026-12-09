"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { formatDate, type ReportIssueAudience } from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { apiGet, apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";

type Issue = { issuedAt: string; issuedByName?: string };

export function IssueReport({ reportId, issue }: { reportId: string; issue: Issue | null }) {
  const router = useRouter();
  const [audience, setAudience] = useState<ReportIssueAudience | null>(null);
  const [issued, setIssued] = useState(issue);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const path = `/api/reports/${encodeURIComponent(reportId)}/issue`;

  async function loadAudience() {
    setBusy(true);
    setError("");
    try {
      setAudience(await apiGet<ReportIssueAudience>(path));
    } catch (error) {
      setError(error instanceof ApiRequestError ? error.message : "Could not load report recipients. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function issueReport() {
    setBusy(true);
    setError("");
    try {
      setIssued(await apiPost<Issue>(path, {}));
      setAudience(null);
      router.refresh();
    } catch (error) {
      setError(error instanceof ApiRequestError ? error.message : "Could not confirm issuance. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (issued) {
    return (
      <Alert role="status" variant="success" title="Issued to funders">
        Issued {formatDate(issued.issuedAt)}{issued.issuedByName ? ` by ${issued.issuedByName}` : ""}.
      </Alert>
    );
  }

  return (
    <section aria-labelledby="issue-report-heading" className="space-y-3 rounded-xl border border-border bg-card p-4">
      <h2 id="issue-report-heading" className="font-semibold">Issue to funders</h2>
      <p className="text-sm text-muted-foreground">Issuing makes this frozen version available to funding partners in their portal. Issuance is permanent.</p>
      {audience ? (
        <>
          {audience.partners.length ? (
            <ul className="space-y-3 text-sm">
              {audience.partners.map((partner) => (
                <li key={partner.name}>
                  <p className="font-medium">{partner.name}</p>
                  {partner.contacts.length ? (
                    <ul className="space-y-1 text-muted-foreground">
                      {partner.contacts.map((contact) => (
                        <li key={contact.email} className="break-all">{contact.name} · {contact.email}</li>
                      ))}
                    </ul>
                  ) : <p className="text-muted-foreground">No active contacts</p>}
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted-foreground">No funding partners are linked to this project.</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="button" className="bg-primary hover:bg-primary-hover" loading={busy} onClick={issueReport}>Confirm &amp; issue</Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => { setAudience(null); setError(""); }}>Cancel</Button>
          </div>
        </>
      ) : (
        <Button type="button" variant="outline" loading={busy} onClick={loadAudience}><ShieldCheck aria-hidden="true" /> Review recipients</Button>
      )}
      {error ? <Alert variant="error" role="alert">{error}</Alert> : null}
    </section>
  );
}
