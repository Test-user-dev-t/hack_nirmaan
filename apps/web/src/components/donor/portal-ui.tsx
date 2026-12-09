import type { ReactNode } from "react";
import { BadgeCheck } from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export const DONOR_CARD = "border-[#cad7e5] text-[#001832] shadow-none";
export const DONOR_MUTED = "text-[#415c7c]";
export const DONOR_LINK = "text-[#003c7a] underline-offset-4 hover:underline";

export function DonorHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="space-y-3">
      <h1 className="break-words text-[28px] font-bold leading-tight tracking-tight sm:text-4xl">
        {title}
      </h1>
      {children}
    </header>
  );
}

export function DonorPanel({
  id, title, children, className,
}: {
  id: string;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section aria-labelledby={`${id}-heading`} id={id} className={cn("scroll-mt-4", className)}>
      <Card className={DONOR_CARD}>
        <CardHeader>
          <CardTitle id={`${id}-heading`} className="text-[#001832]">{title}</CardTitle>
        </CardHeader>
        {children}
      </Card>
    </section>
  );
}

export function VerificationNote({ children }: { children: ReactNode }) {
  return (
    <aside className="flex items-start gap-3 rounded-lg border border-[#cad7e5] bg-[#e6eff9] p-4 text-sm text-[#003c7a]">
      <BadgeCheck className="size-5 shrink-0" aria-hidden="true" />
      <p>{children}</p>
    </aside>
  );
}
