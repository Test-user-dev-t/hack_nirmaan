"use client";

import { useId, useRef, useState } from "react";
import { Check, Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/**
 * Text in a report that staff can change where it stands: shows the words (or a prompt to add
 * some) with an Edit button; editing opens a box in place. Enter saves a one-line field,
 * Ctrl+Enter saves a paragraph, Escape cancels.
 */
export function EditableText({
  label,
  value,
  placeholder,
  onSave,
  multiline = true,
  maxLength,
  className,
}: {
  label: string;
  value: string | undefined;
  placeholder: string;
  onSave: (next: string) => void;
  multiline?: boolean;
  maxLength: number;
  className?: string;
}) {
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? "");
  const editButton = useRef<HTMLButtonElement>(null);

  function close(save: boolean): void {
    if (save) onSave(draft.trim());
    setEditing(false);
    queueMicrotask(() => editButton.current?.focus());
  }

  if (!editing) {
    return (
      <div className={cn("group flex items-start gap-2 rounded-lg border border-dashed border-transparent p-1 -m-1 hover:border-indigo-200 print:border-0", className)}>
        <p className={cn("min-w-0 flex-1 whitespace-pre-line", value ? "" : "italic text-slate-500")}>{value || placeholder}</p>
        <Button
          ref={editButton}
          type="button"
          variant="ghost"
          size="sm"
          className="shrink-0 print:hidden"
          aria-label={`Edit ${label.toLowerCase()}`}
          onClick={() => {
            setDraft(value ?? "");
            setEditing(true);
          }}
        >
          <Pencil aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">Edit</span>
        </Button>
      </div>
    );
  }

  const field = {
    id,
    autoFocus: true,
    value: draft,
    maxLength,
    placeholder,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(event.target.value),
    onKeyDown: (event: React.KeyboardEvent) => {
      if (event.key === "Escape") close(false);
      if (event.key === "Enter" && (!multiline || event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        close(true);
      }
    },
  };

  return (
    <div className={cn("space-y-2 rounded-lg border border-indigo-200 bg-indigo-50/40 p-3 print:hidden", className)}>
      <label htmlFor={id} className="text-xs font-medium text-slate-700">
        {label}
      </label>
      {multiline ? <Textarea rows={4} {...field} /> : <Input {...field} />}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" onClick={() => close(true)}>
          <Check aria-hidden="true" /> Save
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => close(false)}>
          <X aria-hidden="true" /> Cancel
        </Button>
        <span className="ml-auto text-xs tabular-nums text-slate-500">
          {draft.length} / {maxLength}
        </span>
      </div>
    </div>
  );
}
