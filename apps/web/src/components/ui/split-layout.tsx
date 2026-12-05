import type { ReactNode } from "react";

/** Main content on the left; a narrower panel (forms, actions) on the right that stays in view. */
export function SplitLayout({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  if (!aside) return <div className="space-y-6">{children}</div>;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0 space-y-6">{children}</div>
      <aside data-panel className="space-y-6 lg:sticky lg:top-6">{aside}</aside>
    </div>
  );
}
