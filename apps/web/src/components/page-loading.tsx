/** Shown while a page's data loads: shaped like a typical page so nothing jumps when it arrives. */
export function PageLoading({ label = "Loading" }: { label?: string }) {
  return (
    <div className="space-y-6" role="status" aria-live="polite">
      <span className="sr-only">{label}…</span>
      <div className="space-y-3">
        <div className="skeleton h-3 w-32" />
        <div className="skeleton h-8 w-72" />
        <div className="skeleton h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-xl border border-line bg-surface p-5">
            <div className="skeleton h-3 w-24" />
            <div className="skeleton mt-4 h-8 w-20" />
            <div className="skeleton mt-4 h-2 w-full" />
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-line bg-surface p-5">
        <div className="skeleton h-4 w-40" />
        <div className="mt-5 space-y-3">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton h-10 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}
