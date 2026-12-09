"use client";

import { closeDialog } from "@/components/feedback/close-dialog";
import { useEffect, useId, useRef, type ReactNode } from "react";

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
  children: (close: () => void, closeThen: (onClosed: () => void) => void) => ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  function closeThen(onClosed: () => void) {
    if (dialog.current) void closeDialog(dialog.current, onClosed);
  }

  function close() {
    closeThen(onClose);
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) close();
      }}
      className="motion-dialog m-auto max-h-[calc(100%-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl border border-stone-200 bg-white p-5 text-slate-900 shadow-lg backdrop:bg-slate-900/45 sm:p-6"
    >
      <h2 id={titleId} className="break-words text-lg font-semibold">{title}</h2>
      {description && <p id={descriptionId} className="mt-1 break-words text-sm text-slate-600">{description}</p>}
      <div className="mt-5">{children(close, closeThen)}</div>
    </dialog>
  );
}
