"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function TemporaryPassword({ password, onDone }: { password: string; onDone: () => void }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [copyMessage, setCopyMessage] = useState("");

  useEffect(() => {
    input.current?.focus();
  }, []);

  async function copyPassword() {
    try {
      await navigator.clipboard.writeText(password);
      setCopyMessage("Password copied.");
    } catch {
      input.current?.focus();
      input.current?.select();
      setCopyMessage("Password selected. Copy it from the field.");
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Copy this password and share it securely. It is only shown here.</p>
      <div className="space-y-1.5">
        <Label htmlFor={id}>Temporary password</Label>
        <Input ref={input} id={id} value={password} autoComplete="off" readOnly className="font-mono" />
      </div>
      <p role="status" className="text-sm text-muted-foreground">{copyMessage}</p>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={copyPassword}>
          <Copy aria-hidden="true" /> Copy password
        </Button>
        <Button type="button" onClick={onDone}>Done</Button>
      </div>
    </div>
  );
}
