import Link from "next/link";
import { ArrowRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const TONES = {
  indigo: "bg-indigo-50 text-indigo-600",
  emerald: "bg-indigo-50 text-indigo-700",
  amber: "bg-nirmaan-yellow text-indigo-950",
  red: "bg-indigo-50 text-indigo-700",
  slate: "bg-slate-100 text-slate-600",
} as const;

/** A headline number with its label. The icon is decoration; the label carries the meaning. */
export function StatCard({
  label,
  value,
  icon: Icon,
  tone = "indigo",
  hint,
  href,
}: {
  label: string;
  value: string | number;
  icon: LucideIcon;
  tone?: keyof typeof TONES;
  hint?: string;
  /** Makes the whole card a link to the list behind the number. */
  href?: string;
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-slate-500 sm:text-sm">{label}</p>
        <span className={cn("hidden h-9 w-9 shrink-0 items-center sm:flex justify-center rounded-lg", TONES[tone])} aria-hidden="true">
          <Icon className="h-[18px] w-[18px]" />
        </span>
      </div>
      <p
        className={cn(
          "mt-2 font-semibold tracking-tight text-slate-900 tabular-nums",
          String(value).length > 9 ? "text-lg sm:text-xl xl:text-2xl" : "text-2xl sm:text-3xl"
        )}
      >
        {value}
      </p>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
      {href ? (
        <span className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-indigo-700">
          View <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </span>
      ) : null}
    </>
  );
  const frame = "block rounded-xl border border-slate-200 border-t-4 border-t-nirmaan-blue bg-white p-4 shadow-card sm:p-5";
  if (!href) return <div className={frame}>{body}</div>;
  return (
    <Link
      href={href}
      className={cn(frame, "group transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-0.5 hover:border-indigo-400 hover:border-t-nirmaan-blue hover:shadow-md")}
    >
      {body}
    </Link>
  );
}
