"use client";

import { NirmaanLogo } from "@/components/brand/logo";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { signInSchema, type MeResponse } from "@nirman/shared";
import { homePathFor } from "@/components/layout/nav-items";
import { apiGet } from "@/lib/api-client";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Email and password sign-in form with Zod validation. */
export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setErrorMessage(null);

    const parsed = signInSchema.safeParse({ email, password });
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      setErrorMessage(firstIssue?.message ?? "Please check your email and password.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await authClient.signIn.email({
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (result.error) {
        setErrorMessage(
          result.error.message ?? "We could not sign you in with those details."
        );
        return;
      }

      const me = await apiGet<MeResponse>("/api/me").catch(() => null);
      router.push(me ? homePathFor(me.user.role) : "/dashboard");
      router.refresh();
    } catch {
      setErrorMessage("Something went wrong while signing in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="w-full max-w-sm">
      <div className="mb-8 space-y-2">
        <span className="lg:hidden"><NirmaanLogo tone="auto" /></span>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Sign in</h1>
        <p className="text-sm text-ink-3">Welcome back. Use your Nirmaan work account.</p>
      </div>
      <div>
        {/* method="post" keeps the password out of the URL if the page script has not loaded yet. */}
        <form method="post" onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="email">Email address</Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="name@nirman.org"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {errorMessage}
            </div>
          ) : null}

          <Button type="submit" size="lg" className="w-full" disabled={submitting}>
            {submitting ? "Signing in..." : "Sign in"}
          </Button>
        </form>
      </div>
    </div>
  );
}
