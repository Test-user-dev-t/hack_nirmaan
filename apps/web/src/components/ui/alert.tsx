import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const VARIANTS = {
  info: { box: "border-sky-200 bg-sky-50 text-sky-900", Icon: Info, icon: "text-sky-600" },
  success: { box: "border-emerald-200 bg-emerald-50 text-emerald-900", Icon: CheckCircle2, icon: "text-emerald-600" },
  warning: { box: "border-amber-200 bg-amber-50 text-amber-900", Icon: AlertTriangle, icon: "text-amber-600" },
  error: { box: "border-red-200 bg-red-50 text-red-800", Icon: XCircle, icon: "text-red-600" },
} as const;

/**
 * A message box with an icon, so meaning never rests on colour alone.
 * Pass role="alert" for errors that appear after an action, or role="status" for quiet confirmations.
 */
export function Alert({
  variant = "info",
  title,
  children,
  className,
  role,
  id,
  tabIndex,
}: {
  variant?: keyof typeof VARIANTS;
  title?: ReactNode;
  children?: ReactNode;
  className?: string;
  role?: "alert" | "status";
  id?: string;
  tabIndex?: number;
}) {
  const { box, Icon, icon } = VARIANTS[variant];
  return (
    <div role={role} id={id} tabIndex={tabIndex} className={cn("flex gap-3 rounded-lg border px-3.5 py-3 text-sm", box, className)}>
      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", icon)} aria-hidden="true" />
      <div className="min-w-0 space-y-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className="break-words">{children}</div> : null}
      </div>
    </div>
  );
}
