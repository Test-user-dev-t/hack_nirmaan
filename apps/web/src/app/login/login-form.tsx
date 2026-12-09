"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { signInSchema, type MeResponse } from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiGet } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { authClient } from "@/lib/auth-client";
import { homeForRole } from "@/lib/navigation";

type FieldErrors = Partial<Record<"email" | "password", string>>;

const INPUT_STYLE = "border-outline-variant bg-surface-container-lowest text-on-surface shadow-none placeholder:text-outline focus-visible:border-secondary focus-visible:ring-secondary/30 aria-invalid:border-error";

export function LoginForm() {
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (submitting) return;
    setFieldErrors({});
    setErrorMessage(null);

    const form = event.currentTarget;
    const data = new FormData(form);
    const parsed = signInSchema.safeParse({ email: data.get("email"), password: data.get("password") });
    if (!parsed.success) {
      const errors = parsed.error.flatten().fieldErrors;
      setFieldErrors({ email: errors.email?.[0], password: errors.password?.[0] });
      const firstField = form.elements.namedItem(errors.email?.length ? "email" : "password");
      if (firstField instanceof HTMLInputElement) firstField.focus();
      return;
    }

    setSubmitting(true);
    let navigating = false;
    try {
      const result = await authClient.signIn.email({
        ...parsed.data,
        rememberMe: data.has("rememberMe"),
      });
      if (result.error) {
        setErrorMessage(result.error.status === 403
          ? "This account cannot sign in. Contact your workspace administrator."
          : result.error.message || "We could not sign you in with those details.");
        return;
      }

      const { user } = await apiGet<MeResponse>("/api/me");
      window.location.replace(homeForRole(user.role));
      navigating = true;
    } catch (error) {
      setErrorMessage(error instanceof ApiRequestError && error.status === 403
        ? "This account cannot open the workspace. Contact your workspace administrator."
        : "Could not open your workspace. Please try again.");
    } finally {
      if (!navigating) setSubmitting(false);
    }
  }

  return (
    <form method="post" onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor="email" className="block text-xs leading-4 text-on-surface">Work email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="name@nirman.org"
          required
          aria-invalid={!!fieldErrors.email}
          aria-describedby={fieldErrors.email ? "email-error" : undefined}
          className={INPUT_STYLE}
        />
        {fieldErrors.email ? <p id="email-error" role="alert" className="text-xs text-error">{fieldErrors.email}</p> : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="password" className="block text-xs leading-4 text-on-surface">Password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={!!fieldErrors.password}
          aria-describedby={fieldErrors.password ? "password-error" : undefined}
          className={INPUT_STYLE}
        />
        {fieldErrors.password ? <p id="password-error" role="alert" className="text-xs text-error">{fieldErrors.password}</p> : null}
      </div>

      <label className="flex min-h-8 items-center gap-2 text-[13px] text-on-surface-variant">
        <input type="checkbox" name="rememberMe" defaultChecked className="size-4 shrink-0 accent-primary" />
        Keep me signed in on this workstation
      </label>

      {errorMessage ? (
        <Alert variant="error" role="alert" className="border-error/20 bg-error-container text-on-error-container">
          {errorMessage}
        </Alert>
      ) : null}

      <Button
        type="submit"
        size="lg"
        loading={submitting}
        className="w-full bg-primary text-[13px] whitespace-normal text-white shadow-none transition-colors duration-100 hover:bg-primary-container focus-visible:ring-secondary"
      >
        {submitting ? "Signing in…" : "Sign in to workspace"}
        {submitting ? null : <ArrowRight aria-hidden="true" />}
      </Button>
    </form>
  );
}
