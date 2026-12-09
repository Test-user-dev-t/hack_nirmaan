import type { ReactNode } from "react";
import { ArrowDown } from "lucide-react";

/**
 * Main content on the left; a narrower panel (forms, actions) on the right that stays in view.
 * On phones the panel comes after the list, so `jumpLabel` adds a link that skips straight to it.
 */
export function SplitLayout({ children, aside, jumpLabel }: { children: ReactNode; aside?: ReactNode; jumpLabel?: string }) {
  if (!aside) return <div className="space-y-6">{children}</div>;
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0 space-y-6">
        {jumpLabel ? (
          <a
            href="#side-panel"
            className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-dashed border-indigo-300 bg-indigo-50/50 px-4 text-sm font-medium text-indigo-700 lg:hidden"
          >
            <ArrowDown className="h-4 w-4" aria-hidden="true" />
            {jumpLabel}
          </a>
        ) : null}
        {children}
      </div>
      <aside id="side-panel" data-panel className="min-w-0 scroll-mt-20 space-y-6 lg:sticky lg:top-6">
        {aside}
      </aside>
    </div>
  );
}
