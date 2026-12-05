import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 py-16">
      <p className="text-sm font-semibold text-slate-600">Error 404</p>
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="text-sm text-slate-700">The page may have moved, or the link is wrong.</p>
      <Link href="/dashboard" className="text-sm text-indigo-800 underline">
        Go to your dashboard
      </Link>
    </main>
  );
}
