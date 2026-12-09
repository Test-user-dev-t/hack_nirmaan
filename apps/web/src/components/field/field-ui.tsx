import Link from "next/link";
import { ArrowLeft, LoaderCircle } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ApiRequestError } from "@/lib/api-error";
import { cn } from "@/lib/utils";
import type { FieldResult } from "./field-data";

export const fieldMuted = "text-on-surface-variant";
export const fieldControl = "min-h-11 border-outline bg-surface text-base text-on-surface shadow-none";
export const fieldPrimary = "min-h-11 min-w-11 bg-primary-container px-3 text-on-primary-container shadow-none hover:bg-primary";
export const fieldOutline = "min-h-11 min-w-11 border-outline bg-surface-container-lowest px-3 text-on-surface shadow-none hover:bg-surface-container-low";

export function FieldCard({ className, ...props }: ComponentProps<typeof Card>) {
  return <Card className={cn("border-outline-variant bg-surface-container-lowest p-3.5 text-on-surface shadow-none", className)} {...props} />;
}

export function FieldLink({ variant = "default", className, ...props }: ComponentProps<typeof Link> & { variant?: "default" | "outline" }) {
  return <Link className={cn(buttonVariants({ variant }), variant === "default" ? fieldPrimary : fieldOutline, "h-auto whitespace-normal py-2 text-center", className)} {...props} />;
}

export function FieldHeading({ title, subtitle, back }: { title: string; subtitle?: string; back?: { href: string; label: string } }) {
  return (
    <header className="space-y-1">
      {back ? (
        <Link href={back.href} className="inline-flex min-h-11 min-w-11 items-center gap-2 rounded-lg pr-3 text-sm font-medium text-on-surface underline">
          <ArrowLeft aria-hidden="true" className="size-4" /> {back.label}
        </Link>
      ) : null}
      <h1 className="text-xl font-semibold tracking-tight [overflow-wrap:anywhere]">{title}</h1>
      {subtitle ? <p className={cn("text-[13px] [overflow-wrap:anywhere]", fieldMuted)}>{subtitle}</p> : null}
    </header>
  );
}

export function FieldLoading({ page = false }: { page?: boolean }) {
  return (
    <FieldCard className="flex items-center gap-2 text-sm" role="status">
      <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />
      {page ? <h1>Loading ImpactHub Field…</h1> : "Loading…"}
    </FieldCard>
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

export function FieldData<T>({ resource, children }: {
  resource: { result: FieldResult<T>; refresh: () => void };
  children: (data: T) => ReactNode;
}) {
  const { result, refresh } = resource;
  if (result.state === "loading") return <FieldLoading />;
  if (result.state === "error") return <FieldError error={result.error} retry={refresh} />;
  return children(result.data);
}

export function FieldEmpty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <FieldCard className="space-y-1 bg-surface-container-low">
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
