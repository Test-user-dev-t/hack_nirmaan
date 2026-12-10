import { cn } from "@/lib/utils";

/*
 * Loading placeholders shaped like the page that is coming, so nothing jumps when it arrives.
 * The shimmer stops for people who ask their device for less motion.
 */

function Bone({ className }: { className?: string }) {
  return <div className={cn("skeleton", className)} />;
}

function CardBone({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("rounded-xl border border-line bg-surface p-5 shadow-xs", className)}>{children}</div>;
}

function HeaderBone() {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-3">
        <Bone className="h-3 w-40" />
        <Bone className="h-8 w-72" />
        <Bone className="h-4 w-96 max-w-full" />
      </div>
      <Bone className="h-10 w-36 rounded-lg" />
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading the dashboard">
      <HeaderBone />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <CardBone key={i}>
            <div className="flex justify-between">
              <Bone className="h-4 w-24" />
              <Bone className="h-9 w-9 rounded-lg" />
            </div>
            <Bone className="mt-2 h-8 w-20" />
            <Bone className="mt-3 h-3 w-32" />
            <Bone className="mt-5 h-2 w-full rounded-full" />
          </CardBone>
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <CardBone className="xl:col-span-2">
          <Bone className="h-5 w-36" />
          <Bone className="mt-2 h-4 w-80 max-w-full" />
          <div className="mt-6 grid gap-8 lg:grid-cols-2">
            <div className="space-y-3">
              <Bone className="h-4 w-32" />
              <Bone className="h-14 w-48" />
              <Bone className="h-2 w-full rounded-full" />
            </div>
            <div className="space-y-5">
              {[0, 1, 2].map((i) => (
                <div key={i} className="space-y-2">
                  <Bone className="h-4 w-full" />
                  <Bone className="h-1.5 w-full rounded-full" />
                </div>
              ))}
            </div>
          </div>
        </CardBone>
        <CardBone>
          <Bone className="h-5 w-36" />
          <Bone className="mt-5 h-7 w-full rounded" />
          <div className="mt-5 space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <Bone key={i} className="h-5 w-full" />
            ))}
          </div>
        </CardBone>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        {[0, 1].map((i) => (
          <CardBone key={i}>
            <Bone className="h-5 w-44" />
            <Bone className="mt-2 h-4 w-64 max-w-full" />
            <div className="mt-6 flex h-48 items-end gap-6 px-4">
              {[40, 70, 55, 85, 30].map((h) => (
                <div key={h} className="flex flex-1 items-end" style={{ height: `${h}%` }}>
                  <Bone className="h-full w-full rounded-b-none rounded-t-md" />
                </div>
              ))}
            </div>
          </CardBone>
        ))}
      </div>
      <span className="sr-only">Loading the dashboard</span>
    </div>
  );
}

export function ProjectsSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading projects">
      <HeaderBone />
      <CardBone className="space-y-3 p-4">
        <div className="flex flex-col gap-3 md:flex-row">
          <Bone className="h-10 flex-1 rounded-lg" />
          <Bone className="h-10 w-64 rounded-lg" />
        </div>
        <div className="flex gap-2">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Bone key={i} className="h-8 w-24 rounded-full" />
          ))}
        </div>
      </CardBone>
      <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-xs">
        <div className="h-10 border-b border-line bg-surface-2" />
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex items-center gap-6 border-b border-line px-5 py-4 last:border-0">
            <div className="flex-[2] space-y-2">
              <Bone className="h-4 w-3/4" />
              <Bone className="h-3 w-1/2" />
            </div>
            <Bone className="h-6 w-24 rounded-full" />
            <Bone className="hidden h-8 w-8 rounded-full lg:block" />
            <Bone className="hidden h-4 flex-1 md:block" />
            <Bone className="hidden h-4 w-20 sm:block" />
          </div>
        ))}
      </div>
      <span className="sr-only">Loading projects</span>
    </div>
  );
}
