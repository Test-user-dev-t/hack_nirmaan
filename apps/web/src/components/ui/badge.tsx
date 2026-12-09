import * as React from "react";
import { AlertTriangle, CheckCircle2, CircleAlert, Info } from "lucide-react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset [&_svg]:size-3.5",
  {
    variants: {
      variant: {
        default: "bg-indigo-50 text-indigo-700 ring-indigo-600/20",
        secondary: "bg-slate-100 text-slate-700 ring-slate-500/20",
        outline: "bg-white text-slate-700 ring-slate-300",
        success: "bg-indigo-100 text-indigo-800 ring-indigo-700/25",
        warning: "bg-nirmaan-yellow text-indigo-950 ring-indigo-900/25",
        danger: "bg-indigo-900 text-white ring-indigo-900",
        info: "bg-indigo-50 text-indigo-700 ring-indigo-600/20",
      },
    },
    defaultVariants: { variant: "default" },
  }
);

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

const statusIcons: Partial<Record<NonNullable<BadgeProps["variant"]>, typeof Info>> = { success: CheckCircle2, warning: AlertTriangle, danger: CircleAlert, info: Info };

/** Status/role pill. Pair colour with a word or icon; never colour alone. */
export function Badge({ className, variant, children, ...props }: BadgeProps) {
  const Icon = variant ? statusIcons[variant] : undefined;
  const hasIcon = React.Children.toArray(children).some(React.isValidElement);
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props}>
      {Icon && !hasIcon ? <Icon aria-hidden="true" /> : null}
      {children}
    </span>
  );
}
