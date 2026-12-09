/** Shown while a page's data loads. Announced to screen readers. */
export function PageLoading({ label = "Loading", section = false }: { label?: string; section?: boolean }) {
  return (
    <div className="space-y-6" role="status" aria-live="polite">
      {section ? <span className="sr-only">{label}…</span> : <h1 className="sr-only">{label}…</h1>}
      <div className="space-y-2">
        <div className="h-4 w-40 animate-pulse rounded bg-slate-200" />
        <div className="h-7 w-72 max-w-full animate-pulse rounded bg-slate-200" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 animate-pulse rounded-xl bg-white shadow-card" />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-xl bg-white shadow-card" />
    </div>
  );
}
