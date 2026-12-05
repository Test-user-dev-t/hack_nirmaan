/** Shown while a page's data loads. Announced to screen readers. */
export function PageLoading({ label = "Loading" }: { label?: string }) {
  return (
    <div className="min-h-screen bg-slate-50" role="status" aria-live="polite">
      <div className="h-14 border-b border-slate-200 bg-white" />
      <div className="mx-auto max-w-5xl space-y-4 px-4 py-8 sm:px-6">
        <p className="text-sm text-slate-600">{label}...</p>
        <div className="h-8 w-1/2 animate-pulse rounded bg-slate-200" />
        <div className="h-32 animate-pulse rounded-lg bg-slate-200" />
        <div className="h-32 animate-pulse rounded-lg bg-slate-200" />
      </div>
    </div>
  );
}
