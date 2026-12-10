"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { formatAmount, formatDate, type CheckQueueItem } from "@nirman/shared";
import { ExpenseCheckControls } from "@/components/money/expense-check-controls";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerTrigger } from "@/components/ui/drawer";
import { FirstCheckAction } from "./first-check-action";
import type { ExpenseWork } from "./work-data";

type DrawerItem = { check: CheckQueueItem; expense?: never } | { expense: ExpenseWork; check?: never };

export function WorkCheckDrawer({ check, expense, primary }: DrawerItem & { primary?: boolean }) {
  const [open, setOpen] = useState(false);
  const label = check ? "Check field update" : "Check this bill";
  const name = check ? check.siteName ?? check.projectName : expense.description || expense.category;

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <Button size="sm" variant={primary ? "default" : "outline"} aria-label={`${label} for ${name}`}>
          {label} <ArrowRight aria-hidden="true" />
        </Button>
      </DrawerTrigger>
      <DrawerContent title={`${label} · ${name}`} description={check ? check.projectName : expense.projectName}>
        {check ? <FirstCheckAction item={check} onDone={() => setOpen(false)} /> : (
          <div className="space-y-4 text-sm text-slate-700">
            <dl className="space-y-2">
              <div><dt className="font-semibold">Amount</dt><dd>{expense.currency} {formatAmount(expense.amount)}</dd></div>
              <div><dt className="font-semibold">Recorded by</dt><dd>{expense.recordedByName} · {formatDate(expense.spentOn)}</dd></div>
              <div>
                <dt className="font-semibold">Bill</dt>
                <dd>{expense.hasBill ? (
                  <a
                    href={`/api/dashboard/projects/${encodeURIComponent(expense.projectId)}/expenses/${encodeURIComponent(expense.id)}/bill`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-10 items-center rounded text-indigo-700 underline underline-offset-4"
                  >
                    Open attached bill (new tab)
                  </a>
                ) : "No bill attached"}</dd>
              </div>
            </dl>
            <Link href={`/projects/${encodeURIComponent(expense.projectId)}?tab=funds`} className="inline-flex min-h-10 items-center rounded text-indigo-700 underline underline-offset-4">
              Open project funds
            </Link>
            <ExpenseCheckControls projectId={expense.projectId} expenseId={expense.id} hasDecision={false} />
          </div>
        )}
      </DrawerContent>
    </Drawer>
  );
}
