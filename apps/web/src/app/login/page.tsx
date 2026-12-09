import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { ImpactHubBrand } from "@/components/layout/impacthub-brand";
import { SessionUnavailable } from "@/components/layout/session-unavailable";
import { Card } from "@/components/ui/card";
import { ApiRequestError } from "@/lib/api-error";
import { homeForRole } from "@/lib/navigation";
import { getServerSession } from "@/lib/session";
import classroom from "./digital-classroom.webp";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  const { session, issue } = await getServerSession().then(
    (session) => ({ session, issue: null }),
    (error: unknown) => ({ session: null, issue: { forbidden: error instanceof ApiRequestError && error.status === 403 } }),
  );
  if (session) redirect(homeForRole(session.user.role));

  return (
    <div className="impacthub grid min-h-dvh grid-rows-[auto_1fr] bg-surface text-sm text-on-surface lg:grid-cols-12 lg:grid-rows-1">
      <a href="#login-main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-4 focus:z-50 focus:rounded-lg focus:bg-surface-container-lowest focus:px-4 focus:py-2 focus:font-medium">
        Skip to content
      </a>
      <header
        aria-label="About Nirmaan ImpactHub"
        className="flex flex-col gap-8 bg-primary p-4 text-white sm:px-8 lg:col-span-5 lg:justify-between lg:p-10"
      >
        <ImpactHubBrand inverse />

        <div className="hidden max-w-md space-y-5 lg:block">
          <p className="text-[36px] leading-[44px] font-bold tracking-[-0.75px] text-balance">
            From commitments to measurable impact.
          </p>
          <p className="leading-5 text-pretty text-on-primary-container">
            Connect corporate CSR grants, work in the field, verified evidence and donor reporting across India.
          </p>
          <figure className="overflow-hidden rounded-xl border border-white/20">
            <Image
              src={classroom}
              alt="Learners at desktop computers in a classroom"
              sizes="(min-width: 1024px) 40vw, 1px"
              className="h-48 w-full object-cover"
            />
            <figcaption className="flex flex-wrap justify-between gap-2 bg-primary-container px-3 py-2.5 text-xs font-medium">
              <span>Digital learning · Telangana</span>
              <span className="text-on-primary-container">Illustration</span>
            </figcaption>
          </figure>
        </div>

        <p className="hidden text-[11px] font-semibold text-on-primary-container lg:block">
          Nirmaan Organization · Operations and Partnerships Portal
        </p>
      </header>

      <main id="login-main" tabIndex={-1} className="flex items-start justify-center p-4 pt-8 sm:p-8 lg:col-span-7 lg:items-center">
        {issue ? (
          <SessionUnavailable forbidden={issue.forbidden} />
        ) : (
          <Card className="w-full max-w-md space-y-6 border-outline-variant bg-surface-container-lowest p-6 text-on-surface shadow-none sm:p-8">
            <div className="space-y-1">
              <h1 className="text-2xl leading-8 font-semibold tracking-[-0.4px]">Sign in to ImpactHub</h1>
              <p className="leading-5 text-on-surface-variant">Use the email and password for your workspace account.</p>
            </div>
            <LoginForm />
            <footer className="border-t border-outline-variant pt-4 text-xs leading-4 text-on-surface-variant">
              Need help signing in? Contact your workspace administrator.
            </footer>
          </Card>
        )}
      </main>
    </div>
  );
}
