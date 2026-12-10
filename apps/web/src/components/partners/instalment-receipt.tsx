"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { InstalmentRow } from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { toast } from "@/components/ui/toast";
import { apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";

export function InstalmentReceipt({ row, projects, currency, onRecorded }: {
  row: InstalmentRow;
  projects: { id: string; label: string }[];
  currency: string;
  onRecorded: () => Promise<void>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function record(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setError(null);
    try {
      await apiPost(`/api/projects/${encodeURIComponent(String(form.get("project")))}` + "/money/receipts", {
        grantId: row.grantId,
        instalmentId: row.id,
        amount: form.get("amount"),
        receivedOn: form.get("receivedOn"),
        reference: form.get("reference"),
      });
      setOpen(false);
      toast.success("Instalment payment recorded.");
      await onRecorded();
      router.refresh();
    } catch (error) {
      setError(error instanceof ApiRequestError ? error.message : "Could not record the payment.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Button size="sm" type="button" onClick={() => { setError(null); setOpen(true); }}>Record payment <span className="sr-only">for {row.label}</span></Button>
      <Drawer open={open} onOpenChange={(next) => { if (!saving) setOpen(next); }}>
        <DrawerContent title="Record instalment payment" description={`Link the payment for ${row.label} to a funded project.`}>
          <form onSubmit={record} className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="payment-project">Project receiving the payment</Label>
              <NativeSelect id="payment-project" name="project" required defaultValue={projects.length === 1 ? projects[0]?.id : ""}>
                <option value="">Choose a project</option>
                {projects.map((project) => <option key={project.id} value={project.id}>{project.label}</option>)}
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label htmlFor="payment-amount">Amount received ({currency})</Label>
              <Input id="payment-amount" name="amount" defaultValue={row.outstanding} required inputMode="decimal" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="payment-date">Date received</Label>
              <Input id="payment-date" name="receivedOn" required type="date" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="payment-reference">Bank reference (optional)</Label>
              <Input id="payment-reference" name="reference" maxLength={100} />
            </div>
            {error ? <Alert variant="error" role="alert">{error}</Alert> : null}
            <Button type="submit" loading={saving}>Save payment</Button>
          </form>
        </DrawerContent>
      </Drawer>
    </>
  );
}
