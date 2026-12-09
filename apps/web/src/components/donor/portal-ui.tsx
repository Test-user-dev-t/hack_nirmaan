import type { ReactNode } from "react";
import { BadgeCheck } from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export const DONOR_CARD = "border-border text-foreground shadow-none";
export const DONOR_MUTED = "text-muted-foreground";
export const DONOR_LINK = "text-secondary underline-offset-4 hover:underline";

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
          <CardTitle id={`${id}-heading`} className="text-foreground">{title}</CardTitle>
        </CardHeader>
        {children}
      </Card>
    </section>
  );
}

export function VerificationNote({ children }: { children: ReactNode }) {
  return (
    <aside className="flex items-start gap-3 rounded-lg border border-border bg-primary-muted p-4 text-sm text-primary">
      <BadgeCheck className="size-5 shrink-0" aria-hidden="true" />
      <p>{children}</p>
    </aside>
  );
}
