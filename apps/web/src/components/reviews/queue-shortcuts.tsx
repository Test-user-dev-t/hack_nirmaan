"use client";

import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";

export function QueueShortcuts({ selectedId, previous, next, children }: {
  selectedId: string;
  previous?: string;
  next?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const root = useRef<HTMLElement>(null);
  const previousId = useRef(selectedId);

  useEffect(() => {
    if (previousId.current === selectedId) return;
    previousId.current = selectedId;
    const heading = document.getElementById("review-detail-heading");
    (heading?.getClientRects().length ? heading : root.current)?.focus();
  }, [selectedId]);

  function handleKey(event: KeyboardEvent<HTMLElement>) {
    const target = event.target;
    if (
      event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
      !(target instanceof HTMLElement) || target.isContentEditable ||
      target.closest("input, textarea, select, [role='dialog']")
    ) return;

    const form = event.currentTarget.querySelector("#review-decision");
    if (form?.getAttribute("aria-busy") === "true") return;

    if (event.key === "j" || event.key === "k") {
      const href = event.key === "j" ? next : previous;
      if (href) {
        event.preventDefault();
        router.push(href, { scroll: false });
      }
      return;
    }

    const choice = event.key === "a" ? "APPROVED" : event.key === "c" ? "CHANGES_REQUESTED" : null;
    if (!choice || !form?.getClientRects().length) return;
    const option = form.querySelector<HTMLInputElement>(`input[value="${choice}"]`);
    if (!option || option.disabled) return;
    event.preventDefault();
    option.click();
    form.querySelector<HTMLElement>(choice === "APPROVED" ? "button[type='submit']" : "textarea")?.focus();
  }

  return (
    <section ref={root} tabIndex={0} aria-label="Updates to review" aria-describedby="review-keyboard-help"
      className="space-y-4 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600"
      onKeyDown={handleKey}>
      <p id="review-keyboard-help" className="text-sm text-slate-600">
        While focused in the queue, <kbd>J</kbd> and <kbd>K</kbd> move between updates.
        On an open update, <kbd>A</kbd> selects Accept and <kbd>C</kbd> selects Ask for changes. Use Save decision to confirm.
      </p>
      {children}
    </section>
  );
}
