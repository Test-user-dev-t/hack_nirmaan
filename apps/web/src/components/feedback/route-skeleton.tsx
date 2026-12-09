import type { ReactNode } from "react";
import {
  LoadingRegion, Skeleton, SkeletonCards, SkeletonFilters, SkeletonForm, SkeletonHeading,
  SkeletonPanel, SkeletonTable, SkeletonTiles,
} from "./skeleton";

function Split({ children, aside }: { children: ReactNode; aside: ReactNode }) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,380px)]">
      <div className="min-w-0 space-y-4">{children}</div>
      {aside}
    </div>
  );
}

function ChartSkeleton() {
  return (
    <SkeletonPanel>
      <Skeleton className="w-40" />
      <div className="flex h-36 items-end gap-3">
        <Skeleton className="h-1/3 flex-1" />
        <Skeleton className="h-3/5 flex-1" />
        <Skeleton className="h-2/5 flex-1" />
        <Skeleton className="h-4/5 flex-1" />
        <Skeleton className="h-3/5 flex-1" />
        <Skeleton className="h-full flex-1" />
      </div>
    </SkeletonPanel>
  );
}

export function CalendarSkeleton({ days = 35 }: { days?: number }) {
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <SkeletonPanel>
        <Skeleton className="w-32" />
        <div className="grid grid-cols-7 gap-1 sm:gap-2">
          {Array.from({ length: days }, (_, index) => <Skeleton key={index} className="h-9 rounded-md sm:h-12" />)}
        </div>
      </SkeletonPanel>
      <SkeletonCards count={2} />
    </div>
  );
}

export function ReviewDetailSkeleton() {
  return <><SkeletonCards count={1} /><SkeletonTable rows={3} /><SkeletonForm fields={2} /></>;
}

export function DocumentSkeleton() {
  return (
    <SkeletonPanel className="mx-auto max-w-3xl">
      <SkeletonHeading />
      <Skeleton className="h-28 w-full rounded-lg" />
      <SkeletonTable rows={3} />
      <Skeleton className="w-5/6" />
    </SkeletonPanel>
  );
}

export function EvidenceSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 3 }, (_, index) => (
        <SkeletonPanel key={index}>
          <Skeleton className="aspect-video h-auto w-full rounded-lg" />
          <Skeleton className="w-32" />
        </SkeletonPanel>
      ))}
    </div>
  );
}

const layouts = {
  accounts: () => <><SkeletonHeading action /><SkeletonFilters /><SkeletonTable /></>,
  cardQueue: () => <><SkeletonHeading /><SkeletonFilters /><SkeletonCards /></>,
  audit: () => <><SkeletonHeading /><SkeletonPanel><SkeletonFilters /></SkeletonPanel><SkeletonTable /></>,
  calendar: () => <><SkeletonHeading /><SkeletonFilters /><CalendarSkeleton /></>,
  dashboard: () => <><SkeletonHeading action /><SkeletonTiles /><Split aside={<SkeletonCards count={2} />}><ChartSkeleton /><SkeletonTable rows={3} /></Split></>,
  leadership: () => <><SkeletonHeading /><SkeletonTiles /><ChartSkeleton /><SkeletonTable rows={3} /></>,
  document: () => <><SkeletonHeading action /><DocumentSkeleton /></>,
  donor: () => <><SkeletonHeading /><SkeletonCards count={1} /><SkeletonCards grid /></>,
  donorProject: () => <><SkeletonHeading /><SkeletonTiles count={3} /><Split aside={<SkeletonCards count={2} />}><ChartSkeleton /><EvidenceSkeleton /></Split></>,
  evidence: () => <><SkeletonHeading /><SkeletonFilters /><EvidenceSkeleton /></>,
  fieldDetail: () => <><SkeletonHeading /><SkeletonCards count={1} /><SkeletonForm fields={2} /></>,
  fieldHome: () => <><SkeletonHeading /><SkeletonCards /><Skeleton className="h-11 w-full rounded-lg" /></>,
  fieldSubmit: () => <><SkeletonHeading /><SkeletonForm /><SkeletonCards count={1} /></>,
  forbidden: () => <SkeletonPanel><SkeletonHeading /><Skeleton className="h-10 w-32 rounded-lg" /></SkeletonPanel>,
  notifications: () => <div className="max-w-xl"><SkeletonPanel><SkeletonHeading action /><SkeletonCards /></SkeletonPanel></div>,
  portfolio: () => <><SkeletonHeading action /><SkeletonTiles /><SkeletonFilters /><SkeletonTable /></>,
  progress: () => <><SkeletonHeading action /><Split aside={<SkeletonCards count={2} />}><SkeletonFilters /><SkeletonCards /></Split></>,
  project: () => <><SkeletonHeading action /><SkeletonFilters /><SkeletonTiles /><Split aside={<SkeletonCards count={2} />}><SkeletonTable /></Split></>,
  reportList: () => <><SkeletonHeading /><SkeletonCards /></>,
  requests: () => <><SkeletonHeading /><Split aside={<SkeletonForm />}><SkeletonFilters /><SkeletonCards /></Split></>,
  reviewQueue: () => <><SkeletonHeading action /><div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(15rem,1fr)_minmax(0,2.25fr)]"><SkeletonCards /><div className="hidden min-w-0 space-y-4 lg:block"><ReviewDetailSkeleton /></div></div></>,
  setup: () => <><SkeletonHeading /><SkeletonFilters /><SkeletonForm fields={4} /></>,
  table: () => <><SkeletonHeading action /><SkeletonFilters /><SkeletonTable /></>,
  tasks: () => <><SkeletonHeading /><Split aside={<SkeletonForm fields={4} />}><SkeletonCards /></Split></>,
} satisfies Record<string, () => ReactNode>;

export function RouteSkeleton({ label, layout }: { label: string; layout: keyof typeof layouts }) {
  const Layout = layouts[layout];
  return <LoadingRegion label={label} navigation><Layout /></LoadingRegion>;
}
