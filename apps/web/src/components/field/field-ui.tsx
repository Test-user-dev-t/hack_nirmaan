import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { LoadingRegion, SkeletonCards, SkeletonForm } from "@/components/feedback/skeleton";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ApiRequestError } from "@/lib/api-error";
import { cn } from "@/lib/utils";
import type { FieldResult } from "./field-data";

export const fieldMuted = "text-[#4a524d]";
export const fieldControl = "min-h-11 border-[#d5d3c9] bg-[#faf9f6] text-base text-[#1a1d1b] shadow-none focus-visible:ring-[#126967]";
export const fieldPrimary = "min-h-11 bg-[#003629] px-3 text-white shadow-none hover:bg-[#1b4d3e] focus-visible:ring-[#126967]";
export const fieldOutline = "min-h-11 border-[#d5d3c9] bg-white px-3 text-[#003629] shadow-none hover:bg-[#f4f3ee] focus-visible:ring-[#126967]";

export function FieldCard({ className, ...props }: ComponentProps<typeof Card>) {
  return <Card className={cn("border-[#d5d3c9] bg-white p-3.5 text-[#1a1d1b] shadow-none", className)} {...props} />;
}

export function FieldLink({ variant = "default", className, ...props }: ComponentProps<typeof Link> & { variant?: "default" | "outline" }) {
  return <Link className={cn(buttonVariants({ variant }), variant === "default" ? fieldPrimary : fieldOutline, "h-auto whitespace-normal py-2 text-center", className)} {...props} />;
}

export function FieldHeading({ title, subtitle, back }: { title: string; subtitle?: string; back?: { href: string; label: string } }) {
  return (
    <header className="space-y-1">
      {back ? (
        <Link href={back.href} className="inline-flex min-h-11 items-center gap-2 rounded-lg pr-3 text-sm font-medium text-[#126967] hover:underline">
          <ArrowLeft aria-hidden="true" className="size-4" /> {back.label}
        </Link>
      ) : null}
      <h1 className="text-xl font-semibold tracking-tight [overflow-wrap:anywhere]">{title}</h1>
      {subtitle ? <p className={cn("text-[13px] [overflow-wrap:anywhere]", fieldMuted)}>{subtitle}</p> : null}
    </header>
  );
}

export function FieldLoading({ form = false, label = "Loading field information" }: { form?: boolean; label?: string }) {
  return (
    <LoadingRegion label={label}>
      {form ? <SkeletonForm /> : <SkeletonCards count={1} />}
    </LoadingRegion>
  );
}

export function fieldErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiRequestError && error.status === 401) return "Your session ended. Sign in again to continue.";
  if (error instanceof ApiRequestError && error.status === 403) return error.message;
  if (error instanceof Error && !(error instanceof TypeError)) return error.message;
  return fallback;
}

export function FieldError({ error, retry }: { error: unknown; retry?: () => void }) {
  const status = error instanceof ApiRequestError ? error.status : null;
  const title = status === 403 ? "Access restricted" : status === 401 ? "Sign in again" : "Could not load this information";
  return (
    <div className="space-y-2">
      <Alert variant="error" title={title} role="alert">
        {fieldErrorMessage(error, "Check your connection and try again.")}
      </Alert>
      {status === 401 ? <FieldLink href="/login" variant="outline">Sign in</FieldLink> : null}
      {retry && status !== 401 ? (
        <Button type="button" variant="outline" className={fieldOutline} onClick={retry}>Try again</Button>
      ) : null}
    </div>
  );
}

export function FieldData<T>({ resource, children, fallback = <FieldLoading /> }: {
  fallback?: ReactNode;
  resource: { result: FieldResult<T>; refresh: () => void };
  children: (data: T) => ReactNode;
}) {
  const { result, refresh } = resource;
  if (result.state === "loading") return fallback;
  if (result.state === "error") return <FieldError error={result.error} retry={refresh} />;
  return children(result.data);
}

export function FieldEmpty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <FieldCard className="space-y-1 bg-[#f4f3ee]">
      <p className="text-sm font-semibold">{title}</p>
      {children ? <p className={cn("text-[13px]", fieldMuted)}>{children}</p> : null}
    </FieldCard>
  );
}

export function fieldDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  }).format(new Date(value));
}
