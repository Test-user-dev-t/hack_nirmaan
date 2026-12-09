import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const VARIANTS = {
  info: { box: "border-indigo-200 bg-indigo-50 text-indigo-900", Icon: Info, icon: "text-indigo-700" },
  success: { box: "border-indigo-200 bg-indigo-50 text-indigo-900", Icon: CheckCircle2, icon: "text-indigo-700" },
  warning: { box: "border-indigo-200 bg-indigo-50 text-indigo-900", Icon: AlertTriangle, icon: "text-indigo-900" },
  error: { box: "border-indigo-200 bg-indigo-50 text-indigo-800", Icon: XCircle, icon: "text-indigo-700" },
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
