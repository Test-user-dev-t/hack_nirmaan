"use client";

import { useRef, useState } from "react";
import { CheckCircle2, ClipboardList, Clock, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { toast } from "@/components/ui/toast";
import { RequestDecision } from "./request-decision";
import { RequestDetails, requestTitle, type AdminRequest } from "./request-details";
import { REQUEST_LABELS, type RequestStatus } from "./request-types";

const requestStatusStyle = {
  PENDING: { variant: "warning", Icon: Clock },
  APPROVED: { variant: "success", Icon: CheckCircle2 },
  REJECTED: { variant: "danger", Icon: XCircle },
} as const;

export function RequestQueue({ initialItems, status, canDecide }: { initialItems: AdminRequest[]; status: RequestStatus; canDecide: boolean }) {
  const [saved, setSaved] = useState<Record<string, AdminRequest>>({});
  const [selected, setSelected] = useState<AdminRequest | null>(null);
  const decided = useRef(false);
  const results = useRef<HTMLDivElement>(null);
  const items = initialItems.map((item) => saved[item.id] ?? item).filter((item) => item.status === status);

  function close() {
    setSelected(null);
    if (decided.current) requestAnimationFrame(() => results.current?.focus());
    decided.current = false;
  }

  return (
    <div ref={results} tabIndex={-1} aria-label={`${REQUEST_LABELS[status]} requests`} className="space-y-4">
      {!items.length && <EmptyState icon={ClipboardList} title={`No ${REQUEST_LABELS[status].toLowerCase()} requests`} />}
      {items.map((item) => {
        const { variant, Icon } = requestStatusStyle[item.status];
        return (
          <Card key={item.id} id={`request-${item.id}`} className="border-slate-200 shadow-none">
            <CardHeader
              actions={canDecide && item.status === "PENDING" && (
                <Button variant="outline" aria-label={`Review request for ${requestTitle(item)}`} onClick={() => setSelected(item)}>
                  Review request
                </Button>
              )}
            >
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="break-words">{requestTitle(item)}</CardTitle>
                <Badge variant={variant}><Icon aria-hidden="true" /> {REQUEST_LABELS[item.status]}</Badge>
              </div>
            </CardHeader>
            <CardContent><RequestDetails item={item} /></CardContent>
          </Card>
        );
      })}
      {selected && (
        <RequestDecision
          item={selected}
          onClose={close}
          onSaved={(item) => {
            decided.current = true;
            setSaved((items) => ({ ...items, [item.id]: item }));
            toast.success(`Request ${REQUEST_LABELS[item.status].toLowerCase()}.`);
          }}
        />
      )}
    </div>
  );
}
