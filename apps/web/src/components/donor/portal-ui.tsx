import type { ReactNode } from "react";
import { BadgeCheck } from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export const DONOR_CARD = "border-[#d5d3c9] text-[#1a1d1b] shadow-none";
export const DONOR_MUTED = "text-[#4a524d]";
export const DONOR_LINK = "text-[#126967] underline-offset-4 hover:underline";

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
          <CardTitle id={`${id}-heading`} className="text-[#1a1d1b]">{title}</CardTitle>
        </CardHeader>
        {children}
      </Card>
    </section>
  );
}

export function VerificationNote({ children }: { children: ReactNode }) {
  return (
    <aside className="flex items-start gap-3 rounded-lg border border-[#c5ded0] bg-[#e6f4ee] p-4 text-sm text-[#003629]">
      <BadgeCheck className="size-5 shrink-0" aria-hidden="true" />
      <p>{children}</p>
    </aside>
  );
}
