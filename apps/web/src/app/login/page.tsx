import { NirmaanLogo } from "@/components/brand/logo";
import { redirect } from "next/navigation";
import { BadgeCheck, FileBarChart, ShieldCheck } from "lucide-react";
import { getServerSession } from "@/lib/session";
import { LoginForm } from "@/components/login-form";
import { ThemeSwitch } from "@/components/theme/theme-toggle";

export const metadata = { title: "Sign in" };

const POINTS = [
  { icon: BadgeCheck, title: "Verified progress", text: "Field updates are reviewed before they count." },
  { icon: FileBarChart, title: "Donor-ready reports", text: "PDF and Excel built from approved data only." },
  { icon: ShieldCheck, title: "Full audit trail", text: "Nothing is overwritten; every change is recorded." },
];

/** Public sign-in route; redirects signed-in users to /dashboard. */
export default async function LoginPage() {
  const session = await getServerSession();
  if (session) redirect("/dashboard");

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-gradient-to-br from-[#0b1d45] via-[#0f2a66] to-[#123a8c] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-blue-400/25 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-40 -left-20 h-96 w-96 rounded-full bg-amber-400/15 blur-3xl" aria-hidden="true" />
        <div className="relative">
          <NirmaanLogo size="lg" />
        </div>
        <div className="relative max-w-md space-y-8">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-300">From the field to the funder</p>
            <p className="text-3xl font-semibold leading-tight tracking-tight">From field activity to a donor report you can trust.</p>
            <p className="text-blue-100">Commitments, progress, evidence, verification and reporting for every CSR project, in one place.</p>
          </div>
          <ul className="space-y-5">
            {POINTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10" aria-hidden="true">
                  <Icon className="h-5 w-5 text-amber-300" />
                </span>
                <span>
                  <span className="block font-medium">{title}</span>
                  <span className="block text-sm text-blue-100/80">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-blue-200/80">Nirmaan · CSR programme management</p>
      </section>
      <main className="relative flex items-center justify-center bg-canvas px-4 py-12 sm:px-8">
        <ThemeSwitch size="sm" className="absolute right-4 top-4" />
        <LoginForm />
      </main>
    </div>
  );
}
