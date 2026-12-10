"use client";

import { useState } from "react";
import { formatAmount, formatDate, type ExpenseQueueItem } from "@nirman/shared";
import { ExpenseCheckControls } from "@/components/money/expense-check-controls";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { apiGet } from "@/lib/api-client";

export function ExpenseInboxDetail({ item }: { item: ExpenseQueueItem }) {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  async function loadBill() {
    setLoading(true);
    setError(false);
    try {
      const result = await apiGet<{ url: string }>(`/api/notifications/expense-bill/${item.projectId}/${item.expenseId}`);
      setUrl(result.url);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4 [&_input]:placeholder:text-slate-600">
      <div className="rounded-lg border border-slate-200 p-3 text-sm">
        <p className="break-words font-semibold">{item.currency} {formatAmount(item.amount)} · {item.category}</p>
        <p className="mt-1 break-words text-slate-700">{item.description}</p>
        <p className="mt-1 text-slate-600">{formatDate(item.spentOn)} · {item.recordedByName}</p>
      </div>
      {item.hasBill ? (
        <div className="space-y-2">
          {url ? <a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold text-indigo-700 underline">Open bill in a new tab</a> : (
            <Button variant="outline" loading={loading} onClick={() => void loadBill()}>Get bill link</Button>
          )}
          {error ? <Alert role="alert" variant="error" title="Could not open this bill. Try again." /> : null}
        </div>
      ) : <Alert variant="warning" title="No bill is attached." />}
      <ExpenseCheckControls projectId={item.projectId} expenseId={item.expenseId} hasDecision={item.state === "queried"} />
    </div>
  );
}
