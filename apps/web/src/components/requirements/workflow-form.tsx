"use client";

import type { FormEvent, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";
import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import type { ZodType } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiPost } from "@/lib/api-client";
import { ApiRequestError, readResponse } from "@/lib/api-error";

const controlClass = "min-h-11 border-[#003C7A]/60 bg-white text-base text-[#003C7A] focus-visible:border-[#003C7A] focus-visible:ring-[#003C7A]";
export const fieldsClass = "grid min-w-0 gap-3 sm:grid-cols-2";

export function Field({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const generatedId = useId();
  const id = props.id ?? generatedId;
  return (
    <div className="grid min-w-0 gap-1 text-sm font-medium">
      <label htmlFor={id}>{label}</label>
      <Input {...props} id={id} className={controlClass} />
    </div>
  );
}

export function Notes({ label, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  const generatedId = useId();
  const id = props.id ?? generatedId;
  return (
    <div className="grid min-w-0 gap-1 text-sm font-medium">
      <label htmlFor={id}>{label}</label>
      <Textarea {...props} id={id} className={controlClass} />
    </div>
  );
}

export function Select({ label, name, defaultValue, required, children }: {
  label: string;
  name: string;
  defaultValue?: string;
  required?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="grid min-w-0 gap-1 text-sm font-medium">
      <label htmlFor={id}>{label}</label>
      <select id={id} name={name} required={required} defaultValue={defaultValue}
        className={`${controlClass} w-full rounded-lg border px-3 focus-visible:outline-none focus-visible:ring-2`}>
        {children}
      </select>
    </div>
  );
}

export function parseForm<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  throw new Error(result.error.issues.map((issue) => issue.message).join(" "));
}

export function formText(form: FormData, name: string): string {
  return String(form.get(name) ?? "").trim();
}

export function actionError(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) return "Your session has ended. Sign in and try again.";
    if (error.status === 403) return "You do not have permission to take this action.";
    if (error.status === 404) return "This action is currently unavailable.";
    return Object.values(error.fieldErrors).join(" ") || error.message;
  }
  if (error instanceof TypeError) return "Could not connect. Check your connection and try again.";
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

export function WorkflowForm({ children, label, onSave, reset, success = "Saved." }: {
  children: ReactNode;
  label: string;
  onSave: (form: FormData) => Promise<string | void>;
  reset?: boolean;
  success?: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ text: string; failed: boolean }>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const element = event.currentTarget;
    const form = new FormData(element);
    setMessage(undefined);
    setPending(true);
    try {
      const href = await onSave(form);
      if (reset) element.reset();
      setMessage({ text: success, failed: false });
      if (href) router.push(href);
      else window.location.reload();
    } catch (error) {
      setMessage({ text: actionError(error), failed: true });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <fieldset disabled={pending} className="min-w-0 space-y-3">
        {children}
        <Button type="submit" loading={pending}
          className="min-h-11 whitespace-normal bg-[#003C7A] text-white hover:bg-[#003C7A] hover:underline focus-visible:ring-[#003C7A]">
          {label}
        </Button>
      </fieldset>
      {message && (
        <p role={message.failed ? "alert" : "status"} className={`break-words text-sm ${message.failed ? "rounded-md bg-[#FFBC00] p-2" : ""}`}>
          {message.text}
        </p>
      )}
    </form>
  );
}

/** The existing JSON client uses POST and PUT. These two resource updates use PATCH. */
export async function patchWorkflow(path: string, body: unknown) {
  await readResponse(await fetch(path, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }));
}

export async function submitWorkflow<T>(path: string, schema: ZodType<T>, input: unknown) {
  await apiPost(path, parseForm(schema, input));
}
