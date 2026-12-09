"use client";

import { Download } from "lucide-react";
import { useContext, useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { InstallPromptContext } from "./pwa-provider";

export function InstallAppButton() {
  const installation = useContext(InstallPromptContext);
  const [pending, setPending] = useState(false);
  if (!installation?.prompt) return null;

  async function install() {
    if (!installation?.prompt || pending) return;

    const { prompt, setPrompt } = installation;
    setPending(true);

    try {
      await prompt.prompt();
    } catch {
      toast.error("Couldn’t open installation.", "Try your browser’s install option.");
    } finally {
      setPrompt((current) => (current === prompt ? null : current));
      setPending(false);
    }
  }

  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      className="text-inherit hover:bg-transparent hover:text-inherit hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current focus-visible:ring-0 motion-reduce:transition-none motion-reduce:active:scale-none"
      disabled={pending}
      aria-busy={pending || undefined}
      onClick={install}
    >
      <Download aria-hidden="true" />
      Install app
    </Button>
  );
}
