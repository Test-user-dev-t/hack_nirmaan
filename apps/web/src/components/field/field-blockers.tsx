"use client";

import { useRef, useState } from "react";
import { AlertTriangle, ImageIcon, Send } from "lucide-react";
import { fieldBlockerSchema, formatDate, type FieldBlocker, type FieldToday } from "@nirman/shared";
import { apiGet, apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Drawer, DrawerContent, DrawerTrigger } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { PhotoPicker } from "./photo-picker";
import { newClientId, photoMetadata, type FieldPhoto } from "./update-draft";
import { usePhotoTransfers } from "./use-photo-transfers";

export type SiteBlocker = FieldBlocker & { photoName?: string | null };

export function FieldBlockers({ today, blockers, online, onSent }: {
  today: FieldToday; blockers: SiteBlocker[]; online: boolean; onSent: () => void;
}) {
  const [body, setBody] = useState("");
  const [activityId, setActivityId] = useState("");
  const [items, setItems] = useState<FieldPhoto[]>([]);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const clientId = useRef("");
  const transfers = usePhotoTransfers((id, upload) => {
    setItems((previous) => previous.map((photo) => photo.id === id ? { ...photo, upload } : photo));
  });

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (sending) return;
    setError("");
    clientId.current ||= newClientId();
    const result = fieldBlockerSchema.safeParse({ body, activityId: activityId || null, clientId: clientId.current });
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? "Check your note.");
      return;
    }
    setSending(true);
    try {
      const selected = items[0];
      const photo = selected ? photoMetadata(selected, (await transfers.upload(selected)).blobName) : undefined;
      await apiPost("/api/field/blockers", { ...result.data, photo, siteId: today.site.id });
      clientId.current = "";
      setBody("");
      setActivityId("");
      setItems([]);
      toast.success("Blocker sent to your operations team.");
      onSent();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not send your blocker. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle>Raise a site blocker</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={send} className="space-y-4">
            <fieldset disabled={sending} className="space-y-4">
              <div>
                <Label htmlFor="blocker-body">What is stuck?</Label>
                <Textarea id="blocker-body" className="mt-1.5 min-h-24 text-base" value={body} maxLength={1000}
                  required aria-describedby="blocker-help" onChange={(event) => setBody(event.target.value)} />
                <p id="blocker-help" className="mt-1 text-sm text-slate-600">Say what happened and what help you need. Leave out personal details.</p>
              </div>
              {today.activities.length > 0 ? (
                <div>
                  <Label htmlFor="blocker-activity">Related activity (optional)</Label>
                  <NativeSelect id="blocker-activity" className="mt-1.5 min-h-12 text-base" value={activityId}
                    onChange={(event) => setActivityId(event.target.value)}>
                    <option value="">Whole site</option>
                    {today.activities.map((activity) => <option key={activity.id} value={activity.id}>{activity.title}</option>)}
                  </NativeSelect>
                </div>
              ) : null}
              <p className="text-sm font-medium">Photo (optional)</p>
              <PhotoPicker photos={items} limit={1} status={transfers.status} online={online} allowConsent={false}
                onChange={setItems} onUpload={(photo) => { void transfers.upload(photo).catch(() => {}); }} />
            </fieldset>
            {error ? <Alert variant="error" role="alert">{error}</Alert> : null}
            {!online ? <p role="status" className="text-sm text-slate-700">Go online to send this blocker.</p> : null}
            <Button type="submit" className="min-h-12 w-full" loading={sending} disabled={!online}>
              <Send aria-hidden="true" /> Send blocker
            </Button>
          </form>
        </CardContent>
      </Card>
      <section className="space-y-3" aria-labelledby="blocker-history">
        <h2 id="blocker-history" className="font-semibold text-slate-900">My blockers</h2>
        {blockers.length ? <ul className="space-y-3">{blockers.map((blocker) => (
          <li key={blocker.id}>
            <Card className="space-y-2 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge variant={blocker.resolved ? "success" : "warning"}>{blocker.resolved ? "Resolved" : "Open"}</Badge>
                <p className="text-sm text-slate-600">{formatDate(blocker.raisedAt)}</p>
              </div>
              <p className="whitespace-pre-wrap break-words text-sm">{blocker.body}</p>
              {blocker.activityTitle ? <p className="text-sm text-slate-600">{blocker.activityTitle}</p> : null}
              {blocker.resolvedAt ? <p className="text-sm text-slate-600">Resolved {formatDate(blocker.resolvedAt)}</p> : null}
              {blocker.photoName ? <BlockerPhoto id={blocker.id} fileName={blocker.photoName} /> : null}
            </Card>
          </li>
        ))}</ul> : <EmptyState icon={AlertTriangle} title="No blockers raised" description="Send a blocker when you need help with something at your site." />}
      </section>
    </div>
  );
}

function BlockerPhoto({ id, fileName }: { id: string; fileName: string }) {
  const [photoUrl, setPhotoUrl] = useState("");
  const [error, setError] = useState(false);

  async function load() {
    setPhotoUrl("");
    setError(false);
    try {
      const { readUrl } = await apiGet<{ readUrl: string }>(`/api/field/blockers/${id}/photo`);
      setPhotoUrl(readUrl);
    } catch {
      setError(true);
    }
  }

  return (
    <Drawer onOpenChange={(open) => { if (open) void load(); }}>
      <DrawerTrigger asChild>
        <Button type="button" variant="outline" className="min-h-11"><ImageIcon aria-hidden="true" /> View photo</Button>
      </DrawerTrigger>
      <DrawerContent title="Blocker photo" description={fileName}>
        {error ? (
          <Alert variant="error" role="alert" title="Could not open photo">
            <Button type="button" variant="outline" className="mt-2 min-h-11" onClick={() => void load()}>Try again</Button>
          </Alert>
        ) : photoUrl ? (
          // This private Blob URL expires and is already sized for the evidence viewer.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photoUrl} alt="Photo attached to this blocker" className="w-full rounded-lg" onError={() => setError(true)} />
        ) : <p role="status" className="text-sm">Loading photo…</p>}
      </DrawerContent>
    </Drawer>
  );
}
