import { formatDate, type DonorIndicator } from "@nirman/shared";
import { DONOR_MUTED } from "./portal-ui";
import { formatIndicator, formatPercent, percentOfTarget, progressWidth } from "./presentation";

export function IndicatorProgress({ indicator, compact = false }: { indicator: DonorIndicator; compact?: boolean }) {
  const percent = percentOfTarget(indicator);
  const { achieved, target, planned, unit, provenance } = indicator;
  const plannedWidth = planned !== null && Number(target) > 0
    ? progressWidth((Number(planned) / Number(target)) * 100)
    : null;

  return (
    <div className="space-y-2 text-sm">
      <p className="break-words font-semibold">{indicator.name}</p>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 tabular-nums">
        <p className={DONOR_MUTED}>
          {provenance.verifiedOn ? (
            <>
              <strong className="text-[#003c7a]">{formatIndicator(achieved)}</strong>
              {target === null ? ` ${unit}` : ` of ${formatIndicator(target)} ${unit}`}
            </>
          ) : "Awaiting verified figures"}
        </p>
        {percent !== null ? <span className="font-semibold text-[#003c7a]">{formatPercent(percent)}</span> : null}
      </div>
      {percent !== null ? (
        <div className="relative h-2 overflow-hidden rounded-full bg-[#dfe9f4]" aria-hidden="true">
          <div className="h-full rounded-full bg-[#002f60]" style={{ width: progressWidth(percent) }} />
          {plannedWidth !== null && !compact ? (
            <div className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-[#003c7a] ring-1 ring-white" style={{ left: plannedWidth }} />
          ) : null}
        </div>
      ) : null}
      {!compact ? (
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#415c7c]">
          {provenance.verifiedOn ? <span>Verified <time dateTime={provenance.verifiedOn}>{formatDate(provenance.verifiedOn)}</time></span> : null}
          {!provenance.verifiedOn && target !== null ? <span>Target {formatIndicator(target)} {unit}</span> : null}
          {provenance.verifiedOn && target === null ? <span>Target pending</span> : null}
          {planned !== null ? <span>Planned to date {formatIndicator(planned)} {unit}</span> : null}
        </p>
      ) : null}
    </div>
  );
}
