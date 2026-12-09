"use client";

import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { trapDialogFocus } from "@/lib/dialog-focus";

export function AdminDialog({
  title,
  description,
  busy = false,
  onClose,
  children,
}: {
  title: string;
  description?: string;
  busy?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useLayoutEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    element?.showModal();
    return () => {
      element?.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onKeyDown={trapDialogFocus}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      className="m-auto max-h-[calc(100%-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl border border-stone-200 bg-white p-5 text-slate-900 shadow-lg backdrop:bg-slate-900/45 sm:p-6"
    >
      <h2 id={titleId} className="break-words text-lg font-semibold">{title}</h2>
      {description && <p id={descriptionId} className="mt-1 break-words text-sm text-slate-600">{description}</p>}
      <div className="mt-5">{children}</div>
    </dialog>
  );
}
