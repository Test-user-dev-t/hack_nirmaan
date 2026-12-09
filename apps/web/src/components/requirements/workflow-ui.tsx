import Link from "next/link";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/ui/page-header";

export const panelClass = "min-w-0 rounded-xl border border-[#003C7A]/25 bg-white p-4 sm:p-5";
export const linkClass = "rounded-sm font-semibold text-[#003C7A] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#003C7A]";

export function WorkflowPage({ title, description, back, children }: {
  title: string;
  description?: ReactNode;
  back?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-5 text-[#003C7A]">
      {back && <Link href={back.href} className={linkClass}>{back.label}</Link>}
      <PageHeader title={<span className="[overflow-wrap:anywhere] text-[#003C7A]">{title}</span>} description={
        description && <span className="text-[#003C7A]">{description}</span>
      } />
      {children}
    </div>
  );
}

export function WorkflowEmpty({ children }: { children: ReactNode }) {
  return <p className={`${panelClass} text-sm`}>{children}</p>;
}

export function Tag({ children }: { children: ReactNode }) {
  return <span className="inline-flex w-fit rounded-full bg-[#FFBC00] px-2.5 py-1 text-xs font-semibold text-[#003C7A]">{children}</span>;
}
