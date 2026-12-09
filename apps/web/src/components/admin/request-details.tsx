import type { ReactNode } from "react";
import { formatAmount, formatDate } from "@nirman/shared";
import { CHANGE_REQUEST_LABELS, type AccountRequestDto, type ChangeRequestDto } from "./request-types";

export type AdminRequest = AccountRequestDto | ChangeRequestDto;

export function requestTitle(item: AdminRequest): string {
  return "fullName" in item ? item.fullName : CHANGE_REQUEST_LABELS[item.kind];
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-slate-600">{label}</dt>
      <dd className="mt-1 break-words text-sm">{children}</dd>
    </div>
  );
}

export function RequestDetails({ item }: { item: AdminRequest }) {
  const account = "fullName" in item ? item : null;
  const change = "kind" in item ? item : null;
  const requester = account?.requestedBy.name ?? change?.raisedBy.name;

  return (
    <div className="space-y-3">
      <dl className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
        <Detail label="Project">{item.projectName}</Detail>
        {account && <Detail label="Site">{account.siteName}</Detail>}
        <Detail label="Requested by">{requester}</Detail>
        <Detail label="Requested on"><time dateTime={item.createdAt}>{formatDate(item.createdAt)}</time></Detail>
        {account && <Detail label="Email">{account.email}</Detail>}
        {account?.phone && <Detail label="Phone">{account.phone}</Detail>}
        {change?.amount && <Detail label="Amount requested"><span className="tabular-nums">{formatAmount(change.amount)}</span></Detail>}
        {change?.neededBy && <Detail label="Needed by"><time dateTime={change.neededBy}>{formatDate(change.neededBy)}</time></Detail>}
      </dl>
      <dl>
        <Detail label="Reason"><span className="whitespace-pre-wrap">{item.reason}</span></Detail>
      </dl>
      {item.decision && (
        <dl className="space-y-3 rounded-lg border border-slate-200 p-3">
          <Detail label="Decision by">
            {item.decision.by.name} · <time dateTime={item.decision.at}>{formatDate(item.decision.at)}</time>
          </Detail>
          <Detail label="Decision note"><span className="whitespace-pre-wrap">{item.decision.note}</span></Detail>
        </dl>
      )}
    </div>
  );
}
