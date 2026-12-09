import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("skeleton h-4 max-w-full rounded-sm", className)} />;
}

export function LoadingRegion({ label, children, className, navigation = false }: {
  label: string;
  children: ReactNode;
  className?: string;
  navigation?: boolean;
}) {
  return (
    <div role="status" className={className} data-route-loading={navigation ? "" : undefined}>
      <span className="sr-only">{label}…</span>
      <div aria-hidden="true" className="space-y-4">{children}</div>
    </div>
  );
}

export function SkeletonHeading({ action = false }: { action?: boolean }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0 max-w-full space-y-2">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-3.5 w-72" />
      </div>
      {action ? <Skeleton className="h-10 w-28 rounded-lg" /> : null}
    </div>
  );
}

export function SkeletonPanel({ children, className }: { children: ReactNode; className?: string }) {
  return <Card className={cn("skeleton-panel min-w-0 space-y-4 p-4 shadow-none sm:p-5", className)}>{children}</Card>;
}

export function SkeletonFilters() {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-[2fr_1fr_1fr]">
      <Skeleton className="col-span-2 h-10 rounded-lg md:col-span-1" />
      <Skeleton className="h-10 rounded-lg" />
      <Skeleton className="h-10 rounded-lg" />
    </div>
  );
}

export function SkeletonTiles({ count = 4 }: { count?: number }) {
  return (
    <div className={cn("grid grid-cols-2 gap-3", count === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4")}>
      {Array.from({ length: count }, (_, index) => (
        <SkeletonPanel key={index}>
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-7 w-14" />
        </SkeletonPanel>
      ))}
    </div>
  );
}

export function SkeletonTable({ rows = 4 }: { rows?: number }) {
  return (
    <SkeletonPanel>
      <Skeleton className="w-28" />
      <div className="skeleton-divider divide-y">
        {Array.from({ length: rows + 1 }, (_, index) => (
          <div
            key={index}
            className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] items-center gap-4 py-3 sm:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]"
          >
            <div className="space-y-2">
              <Skeleton className={index === 0 ? "h-3 w-20" : "w-40"} />
              {index > 0 ? <Skeleton className="h-3 w-20" /> : null}
            </div>
            <Skeleton className="hidden h-3 w-24 sm:block" />
            <Skeleton className="hidden h-3 w-20 sm:block" />
            <Skeleton className={index === 0 ? "h-3 w-16" : "h-5 w-20 rounded-full"} />
          </div>
        ))}
      </div>
    </SkeletonPanel>
  );
}

export function SkeletonCards({ count = 3, grid = false }: { count?: number; grid?: boolean }) {
  return (
    <div className={cn("grid gap-3", grid && "sm:grid-cols-2 xl:grid-cols-3")}>
      {Array.from({ length: count }, (_, index) => (
        <SkeletonPanel key={index}>
          <div className="flex items-start justify-between gap-3">
            <Skeleton className="w-40" />
            <Skeleton className="h-5 w-16 shrink-0 rounded-full" />
          </div>
          <Skeleton className="h-3 w-52" />
          <Skeleton className="h-3 w-28" />
        </SkeletonPanel>
      ))}
    </div>
  );
}

export function SkeletonForm({ fields = 3 }: { fields?: number }) {
  return (
    <SkeletonPanel>
      <Skeleton className="h-5 w-36" />
      {Array.from({ length: fields }, (_, index) => (
        <div key={index} className="space-y-2">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-10 rounded-lg" />
        </div>
      ))}
      <Skeleton className="h-10 w-32 rounded-lg" />
    </SkeletonPanel>
  );
}
