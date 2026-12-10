"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Bell, CalendarDays, ClipboardList, Home, MapPin, Send } from "lucide-react";
import { formatDate, type FieldToday, type FieldUpdate } from "@nirman/shared";
import { apiGet } from "@/lib/api-client";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { FieldBlockers, type SiteBlocker } from "./field-blockers";
import { FieldInbox } from "./field-inbox";
import { UpdateForm } from "./update-form";
import { useUpdateDraft, type FieldDraftController } from "./use-update-draft";

const sections = [
  { id: "today", title: "Today", Icon: Home },
  { id: "updates", title: "Updates", Icon: ClipboardList },
  { id: "blockers", title: "Blockers", Icon: AlertTriangle },
  { id: "inbox", title: "Inbox", Icon: Bell },
] as const;

type Section = typeof sections[number]["id"];
export type SiteToday = FieldToday & {
  dueActivities: { id: string; title: string; dueOn: string; overdue: boolean }[];
};
export type HistoryPage = { updates: FieldUpdate[]; page: { nextCursor: string | null } };

export function FieldWorkspace({ ownerId, today, history, blockers }: {
  ownerId: string;
  today: SiteToday;
  history: HistoryPage;
  blockers: SiteBlocker[];
}) {
  const router = useRouter();
  const [section, setSection] = useState<Section>("today");
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState("");
  const region = useRef<HTMLDivElement>(null);
  const focusNext = useRef(false);
  const controller = useUpdateDraft(ownerId, today, () => {
    show("updates");
    router.refresh();
  });

  useEffect(() => {
    if (!focusNext.current) return;
    focusNext.current = false;
    region.current?.focus();
  }, [section, editing]);

  function show(next: Section) {
    focusNext.current = true;
    setNotice("");
    setEditing(false);
    setSection(next);
  }

  function openUpdate(correction?: FieldUpdate) {
    if (!controller.ready) return;
    controller.open(correction);
    setNotice(correction && controller.draft && controller.draft.correction?.id !== correction.id
      ? "Finish or discard your current draft before starting this correction." : "");
    setSection("today");
    setEditing(true);
  }

  return (
    <div className="mx-auto max-w-xl space-y-4 pb-20 sm:pb-0">
      <PageHeader title={today.site.name} description={today.project.name}
        meta={<Badge><MapPin aria-hidden="true" /> My site</Badge>} />
      <nav aria-label="Field sections"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-slate-200 bg-white px-2 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] shadow-lg sm:static sm:rounded-xl sm:border sm:shadow-card">
        {sections.map(({ id, title, Icon }) => (
          <Button key={id} type="button" variant="ghost" aria-current={section === id ? "page" : undefined}
            onClick={() => show(id)}
            className={`h-13 flex-col gap-1 px-0 text-xs sm:flex-row sm:gap-2 sm:text-sm ${section === id ? "bg-indigo-50 !text-indigo-800" : ""}`}>
            <Icon aria-hidden="true" /> {title}
          </Button>
        ))}
      </nav>

      {!controller.online ? <Alert title="You’re offline" role="status">You can still work on your update.</Alert> : null}
      {controller.storageError ? <Alert variant="warning" role="alert" title="Could not save on this phone">
        Keep this page open until you can send your update.
      </Alert> : null}
      {controller.draft?.capturedAt ? <QueueStatus controller={controller} /> : null}
      {controller.sendError && !controller.draft?.capturedAt && !editing ? (
        <Alert variant="error" role="alert" title="Check your saved update">{controller.sendError}</Alert>
      ) : null}
      {notice ? <Alert variant="info" role="status">{notice}</Alert> : null}

      <div ref={region} tabIndex={-1} aria-label={sections.find(({ id }) => id === section)?.title}
        role="region" className="space-y-4 focus:outline-none">
        {section === "today" && editing && controller.draft ? (
          <UpdateForm today={today} draft={controller.draft} controller={controller} onClose={() => show("today")} />
        ) : section === "today" ? (
          <Today today={today} history={history} controller={controller} onUpdate={openUpdate} onHistory={() => show("updates")} />
        ) : null}
        {section === "updates" ? <History initial={history} ready={controller.ready} onCorrect={openUpdate} /> : null}
        {section === "blockers" ? (
          <FieldBlockers today={today} blockers={blockers} online={controller.online} onSent={() => router.refresh()} />
        ) : null}
        {section === "inbox" ? <FieldInbox /> : null}
      </div>
    </div>
  );
}

function QueueStatus({ controller }: { controller: FieldDraftController }) {
  if (controller.submitting) return <Alert role="status" title="Sending your update…" />;
  if (controller.sendError) {
    return (
      <Alert variant="error" role="alert" title="Update still waiting to send">
        <p>{controller.sendError}</p>
        <Button type="button" variant="outline" className="mt-2 min-h-11" disabled={!controller.online}
          onClick={controller.send}>Retry sending</Button>
      </Alert>
    );
  }
  return <Alert variant="info" role="status" title="Will send when online">
    Your update is saved on this phone. Open this page when you’re back online.
  </Alert>;
}

function Today({ today, history, controller, onUpdate, onHistory }: {
  today: SiteToday; history: HistoryPage; controller: FieldDraftController;
  onUpdate: (update?: FieldUpdate) => void; onHistory: () => void;
}) {
  const latest = today.recent[0];
  const requested = history.updates.find((update) => update.state === "changes_requested" && !update.corrected);
  const draft = controller.draft;

  return (
    <>
      <section aria-labelledby="today-heading" className="space-y-3">
        <h2 id="today-heading" className="text-lg font-semibold text-slate-900">Today</h2>
        <Card className="border-indigo-200">
          <CardHeader>
            <CardTitle>{today.due ? `${today.due.label} update is due` : "Site update"}</CardTitle>
            <p className="text-sm text-slate-600">
              {draft?.capturedAt ? "You can review the update while it waits to send."
                : draft && !controller.storageError ? controller.saving ? "Saving draft…" : "Draft saved on this phone."
                : today.due ? "Send the month’s figures, activities and photos." : "Send an update for a reporting month."}
            </p>
          </CardHeader>
          <CardContent>
            <Button type="button" className="min-h-14 w-full text-base" disabled={!controller.ready} onClick={() => onUpdate()}>
              <Send aria-hidden="true" /> {draft?.capturedAt ? "View queued update" : draft ? "Continue draft" : "Send update"}
            </Button>
          </CardContent>
        </Card>
        {requested ? (
          <Alert variant="warning" title={`Changes asked for · ${requested.periodLabel}`}>
            <p>{requested.reviewerComment ?? "Check your update and send the corrected details."}</p>
            <Button type="button" variant="outline" className="mt-2 min-h-11" disabled={!controller.ready}
              onClick={() => onUpdate(requested)}>Correct update</Button>
          </Alert>
        ) : null}
      </section>
      <Card>
        <CardHeader><CardTitle>Due this week</CardTitle></CardHeader>
        <CardContent>
          {today.dueActivities.length ? <ul className="divide-y divide-slate-200">
            {today.dueActivities.map((activity) => (
              <li key={activity.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm first:pt-0 last:pb-0">
                <span className="font-medium">{activity.title}</span>
                <Badge variant={activity.overdue ? "warning" : "outline"}>
                  <CalendarDays aria-hidden="true" /> {activity.overdue ? "Overdue · " : ""}{formatDate(activity.dueOn)}
                </Badge>
              </li>
            ))}
          </ul> : <p className="text-sm text-slate-600">No unfinished activities due this week or overdue.</p>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Last update</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {latest ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">{latest.periodLabel}</p><ReviewStatus update={latest} />
              </div>
              <p className="text-sm text-slate-600">Sent {formatDate(latest.submittedAt)}</p>
              <Button type="button" variant="outline" className="min-h-11" onClick={onHistory}>See update history</Button>
            </>
          ) : <p className="text-sm text-slate-600">You haven’t sent an update yet.</p>}
        </CardContent>
      </Card>
    </>
  );
}

function ReviewStatus({ update }: { update: FieldUpdate }) {
  if (update.corrected) return <Badge variant="secondary">Correction sent</Badge>;
  if (update.state === "approved") return <Badge variant="success">Approved</Badge>;
  if (update.state === "changes_requested") return <Badge variant="warning">Changes asked for</Badge>;
  return <Badge variant="info">Waiting for review</Badge>;
}

function History({ initial, ready, onCorrect }: {
  initial: HistoryPage; ready: boolean; onCorrect: (update: FieldUpdate) => void;
}) {
  const [older, setOlder] = useState<HistoryPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const cursor = older ? older.page.nextCursor : initial.page.nextCursor;
  const updates = [...new Map([...initial.updates, ...(older?.updates ?? [])].map((row) => [row.id, row])).values()];

  async function loadMore() {
    if (!cursor) return;
    setError(false);
    setLoading(true);
    try {
      const page = await apiGet<HistoryPage>(`/api/field/submissions?limit=30&cursor=${encodeURIComponent(cursor)}`);
      setOlder((previous) => ({ updates: [...(previous?.updates ?? []), ...page.updates], page: page.page }));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section aria-labelledby="history-heading" className="space-y-3">
      <h2 id="history-heading" className="text-lg font-semibold text-slate-900">My updates</h2>
      {updates.length ? <ul className="space-y-3">
        {updates.map((update) => (
          <li key={update.id}>
            <Card className="space-y-2 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">{update.periodLabel}</h3><ReviewStatus update={update} />
              </div>
              <p className="text-sm text-slate-600">Sent {formatDate(update.submittedAt)}</p>
              {update.notes ? <p className="whitespace-pre-wrap break-words text-sm">{update.notes}</p> : null}
              {update.state === "changes_requested" ? (
                <Alert variant="warning" title="Reviewer’s comment">{update.reviewerComment ?? "Please review this update."}</Alert>
              ) : null}
              {update.state === "changes_requested" && !update.corrected ? (
                <Button type="button" variant="outline" className="min-h-11" disabled={!ready} onClick={() => onCorrect(update)}>
                  Correct update
                </Button>
              ) : null}
            </Card>
          </li>
        ))}
      </ul> : <EmptyState icon={ClipboardList} title="No updates yet" description="Updates will appear here after you send them." />}
      {error ? <Alert variant="error" role="alert">Could not load older updates. Try again.</Alert> : null}
      {cursor ? <Button type="button" variant="outline" className="min-h-11" loading={loading} onClick={() => void loadMore()}>
        Load older updates
      </Button> : null}
    </section>
  );
}
