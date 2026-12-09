import { NirmaanLogo } from "@/components/brand/logo";
import { redirect } from "next/navigation";
import { BadgeCheck, FileBarChart, ShieldCheck } from "lucide-react";
import { getServerSession } from "@/lib/session";
import { LoginForm } from "@/components/login-form";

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
      <section className="relative hidden overflow-hidden bg-gradient-to-br from-[#003629] via-[#1B4D3E] to-[#126967] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-emerald-300/20 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-40 -left-20 h-96 w-96 rounded-full bg-amber-300/15 blur-3xl" aria-hidden="true" />
        <div className="relative">
          <NirmaanLogo size="lg" />
        </div>
        <div className="relative max-w-md space-y-8">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-100">Nirmaan ImpactHub</p>
            <p className="text-3xl font-semibold leading-tight tracking-tight">From commitments to measurable impact.</p>
            <p className="text-emerald-50">Track progress, verify evidence, and share donor-ready reports for every CSR project.</p>
          </div>
          <ul className="space-y-5">
            {POINTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10" aria-hidden="true">
                  <Icon className="h-5 w-5 text-emerald-100" />
                </span>
                <span>
                  <span className="block font-medium">{title}</span>
                  <span className="block text-sm text-emerald-50/85">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-emerald-100/80">Nirmaan · CSR programme management</p>
      </section>
      <main className="flex items-center justify-center px-4 py-12 sm:px-8">
        <LoginForm />
      </main>
    </div>
  );
}
