import { redirect } from "next/navigation";
import { BadgeCheck, FileBarChart, ShieldCheck } from "lucide-react";
import { homePathFor } from "@nirman/shared";
import { NirmaanLogo } from "@/components/brand/logo";
import { LoginForm } from "@/components/login-form";
import { getServerSession } from "@/lib/session";

const POINTS = [
  { icon: BadgeCheck, title: "Verified progress", text: "Field updates are checked on the ground and approved before they count." },
  { icon: FileBarChart, title: "Audit-ready donor reports", text: "PDF and Excel reports locked to approved numbers and consented evidence." },
  { icon: ShieldCheck, title: "Full accountability", text: "Append-only records, separation of duties, and traceable commitments." },
];

/** Public sign-in route; redirects signed-in users to their role's landing page. */
export default async function LoginPage() {
  const session = await getServerSession();
  if (session) redirect(homePathFor(session.user.role));

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <section className="hidden border-r border-slate-800 bg-[#0f1f42] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div>
          <NirmaanLogo size="lg" />
        </div>
        <div className="max-w-md space-y-8">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-300">
              From commitments to measurable impact
            </p>
            <h2 className="text-3xl font-semibold leading-tight tracking-tight">
              One source of truth from the school or skilling centre to the CSR partner.
            </h2>
            <p className="text-sm leading-relaxed text-blue-100/85">
              Commitments, milestones, site evidence, verification, fund utilisation, and donor reporting for Nirmaan programmes.
            </p>
          </div>
          <ul className="space-y-5 border-t border-white/10 pt-6">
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
        <p className="text-xs text-blue-200/75">Nirmaan Organization · Schedule VII CSR Operations & Accountability</p>
      </section>
      <main className="flex items-center justify-center bg-white px-4 py-12 sm:px-8">
        <LoginForm />
      </main>
    </div>
  );
}
