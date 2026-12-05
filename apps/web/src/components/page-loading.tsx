/** Shown while a page's data loads. Announced to screen readers. */
export function PageLoading({ label = "Loading" }: { label?: string }) {
  return (
    <div className="min-h-screen" role="status" aria-live="polite">
      <div className="hidden bg-slate-900 lg:fixed lg:inset-y-0 lg:block lg:w-64" />
      <div className="h-14 bg-slate-900 lg:hidden" />
      <div className="lg:pl-64">
        <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-10">
          <span className="sr-only">{label}...</span>
          <div className="space-y-2">
            <div className="h-4 w-40 animate-pulse rounded bg-slate-200" />
            <div className="h-7 w-72 animate-pulse rounded bg-slate-200" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-28 animate-pulse rounded-xl bg-white shadow-card" />
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-xl bg-white shadow-card" />
        </div>
      </div>
    </div>
  );
}
