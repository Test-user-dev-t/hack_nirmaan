/** A single visual indicator for pending links and streamed route fallbacks. */
export function NavigationProgress() {
  return (
    <div aria-hidden="true" className="navigation-progress pointer-events-none fixed inset-x-0 top-0 z-[90] h-[3px] overflow-hidden print:hidden">
      <div className="h-full w-2/5 bg-primary" />
    </div>
  );
}
