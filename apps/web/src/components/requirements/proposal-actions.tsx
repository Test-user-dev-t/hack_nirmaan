"use client";

import { useRef, useState } from "react";
import {
  ALLOWED_IMAGE_MIME_TYPES, confirmUploadSchema, markProposalSentSchema, proposalExportQuerySchema,
  readUrlQuerySchema, recordProposalDonorDecisionSchema, uploadUrlRequestSchema, type ProposalVersionDto,
} from "@nirman/shared";
import { Button } from "@/components/ui/button";
import { apiGet, apiPost } from "@/lib/api-client";
import { readResponse } from "@/lib/api-error";
import { uploadPhoto } from "@/lib/upload-photo";
import { actionError, Field, fieldsClass, formText, Notes, parseForm, Select, submitWorkflow, WorkflowForm } from "./workflow-form";

export function ProposalExports({ path, version }: { path: string; version: ProposalVersionDto }) {
  const [pending, setPending] = useState<"pdf" | "docx">();
  const [error, setError] = useState<string>();

  async function download(format: "pdf" | "docx") {
    setPending(format);
    setError(undefined);
    try {
      const query = proposalExportQuerySchema.parse({ format, versionId: version.id });
      const response = await fetch(`${path}/export?${new URLSearchParams(query)}`);
      if (!response.ok) await readResponse(response);
      const url = URL.createObjectURL(await response.blob());
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `proposal-v${version.versionNo}.${format}`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setError(actionError(error));
    } finally {
      setPending(undefined);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {(["pdf", "docx"] as const).map((format) => (
          <Button type="button" key={format} variant="outline" disabled={pending !== undefined}
            loading={pending === format} onClick={() => void download(format)}
            aria-label={`Export version ${version.versionNo} as ${format.toUpperCase()}`}
            className="min-h-11 border-[#003C7A] text-[#003C7A] hover:bg-white hover:underline focus-visible:ring-[#003C7A]">
            Export {format.toUpperCase()}
          </Button>
        ))}
      </div>
      {error && <p role="alert" className="rounded-md bg-[#FFBC00] p-2 text-sm">{error}</p>}
    </div>
  );
}

export function MarkSentForm({ path, versionId }: { path: string; versionId: string }) {
  return (
    <WorkflowForm label="Mark as sent" onSave={(form) => {
      const date = new Date(formText(form, "sentToDonorAt"));
      return submitWorkflow(`${path}/sent`, markProposalSentSchema, {
        versionId,
        sentToDonorAt: Number.isNaN(date.getTime()) ? "" : date.toISOString(),
      });
    }}>
      <Field label="Date and time sent (local time)" name="sentToDonorAt" type="datetime-local" required />
    </WorkflowForm>
  );
}

export function DonorDecisionForm({ path, versionId }: { path: string; versionId: string }) {
  const uploaded = useRef<{ file: File; key: string } | null>(null);
  const [progress, setProgress] = useState<number>();

  return (
    <WorkflowForm label="Record donor decision" onSave={async (form) => {
      const evidence = form.get("evidence");
      if (!(evidence instanceof File) || !evidence.size) throw new Error("Choose the donor’s evidence file.");
      const metadata = parseForm(uploadUrlRequestSchema, {
        fileName: evidence.name, contentType: evidence.type, sizeBytes: evidence.size,
      });
      const draft = parseForm(recordProposalDonorDecisionSchema, {
        versionId,
        decision: formText(form, "decision"),
        decidedOn: formText(form, "decidedOn"),
        decidedByName: formText(form, "decidedByName"),
        evidenceBlobKey: "pending",
        note: formText(form, "note") || undefined,
      });

      if (uploaded.current?.file !== evidence) {
        try {
          const key = await uploadPhoto(evidence, setProgress);
          await apiPost("/api/storage/confirm", parseForm(confirmUploadSchema, { ...metadata, blobName: key }));
          uploaded.current = { file: evidence, key };
        } finally {
          setProgress(undefined);
        }
      }
      await submitWorkflow(`${path}/donor-decision`, recordProposalDonorDecisionSchema, {
        ...draft, evidenceBlobKey: uploaded.current.key,
      });
    }}>
      <div className={fieldsClass}>
        <Select label="Donor decision" name="decision" defaultValue="" required>
          <option value="" disabled>Choose the decision</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Declined</option>
        </Select>
        <Field label="Decision date" name="decidedOn" type="date" required />
        <Field label="Donor decision maker" name="decidedByName" maxLength={200} required />
      </div>
      <Field label="Evidence screenshot or photo (JPEG, PNG, WebP, up to 10 MB)"
        name="evidence" type="file" accept={ALLOWED_IMAGE_MIME_TYPES.join(",")} required />
      {progress !== undefined && <p role="status" className="text-sm">Uploading evidence · {progress}%</p>}
      <Notes label="Decision note (optional)" name="note" maxLength={2000} />
    </WorkflowForm>
  );
}

export function DecisionEvidence({ blobKey }: { blobKey: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [link, setLink] = useState<{ readUrl: string; expiresAt: string }>();

  async function requestLink() {
    setPending(true);
    setError(undefined);
    setLink(undefined);
    try {
      const params = readUrlQuerySchema.parse({ blobName: blobKey });
      setLink(await apiGet(`/api/storage/read-url?${new URLSearchParams(params)}`));
    } catch (error) {
      setError(actionError(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" variant="outline" loading={pending} onClick={() => void requestLink()}
        className="min-h-11 border-[#003C7A] text-[#003C7A] hover:bg-white hover:underline focus-visible:ring-[#003C7A]">
        {link ? "Refresh evidence link" : "Get evidence link"}
      </Button>
      {link && (
        <a className="rounded-sm text-sm font-semibold underline underline-offset-4 focus-visible:outline-2"
          href={link.readUrl} target="_blank" rel="noreferrer">
          Open evidence (new tab)
        </a>
      )}
      {error && <p role="alert" className="rounded-md bg-[#FFBC00] p-2 text-sm">{error}</p>}
    </div>
  );
}
