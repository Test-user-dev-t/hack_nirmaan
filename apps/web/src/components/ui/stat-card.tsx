import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const TONES = {
  indigo: "bg-brand-soft text-brand-ink",
  emerald: "bg-ok-soft text-ok-ink",
  amber: "bg-warn-soft text-warn-ink",
  red: "bg-bad-soft text-bad-ink",
  violet: "bg-quiet-soft text-quiet-ink",
  slate: "bg-surface-2 text-ink-2",
} as const;

/** A headline number with its label. The icon is decoration; the label carries the meaning. */
export function StatCard({
  label,
  value,
  icon: Icon,
  tone = "indigo",
  hint,
  href,
  footer,
}: {
  label: string;
  value: string | number;
  icon: LucideIcon;
  tone?: keyof typeof TONES;
  hint?: ReactNode;
  /** Makes the whole card a link to the list behind the number. */
  href?: string;
  /** A small chart or breakdown under the number. */
  footer?: ReactNode;
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-ink-3">{label}</p>
        <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", TONES[tone])} aria-hidden="true">
          <Icon className="h-[18px] w-[18px]" />
        </span>
      </div>
      <p
        className={cn(
          "figures mt-1 font-display font-semibold tracking-tight text-ink",
          String(value).length > 9 ? "text-2xl" : "text-[2.25rem] leading-none"
        )}
      >
        {value}
      </p>
      {hint ? <div className="mt-2 text-sm text-ink-3">{hint}</div> : null}
      {footer ? <div className="mt-4">{footer}</div> : null}
      {href ? (
        <ArrowUpRight
          className="absolute bottom-4 right-4 h-4 w-4 text-ink-3 opacity-0 transition-[opacity,transform] duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
          aria-hidden="true"
        />
      ) : null}
    </>
  );
  const frame = "relative block rounded-xl border border-line bg-surface p-5 shadow-xs";
  if (!href) return <div className={frame}>{body}</div>;
  return (
    <Link href={href} className={cn(frame, "group transition-[border-color,box-shadow] duration-150 hover:border-line-strong hover:shadow-md")}>
      {body}
    </Link>
  );
}
