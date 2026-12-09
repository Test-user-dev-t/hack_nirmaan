"use client";

import { useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Drawer, DrawerContent } from "@/components/ui/drawer";

/**
 * Keeps tables and workspaces calm by opening creation/editing forms inside an accessible
 * slide-over Drawer instead of stacking permanent form cards at the bottom of pages.
 */
export function FormDrawerButton({
  buttonLabel,
  title,
  description,
  variant = "default",
  size = "default",
  children,
}: {
  buttonLabel: string;
  title: string;
  description?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button type="button" variant={variant} size={size} onClick={() => setOpen(true)}>
        <Plus aria-hidden="true" />
        {buttonLabel}
      </Button>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent title={title} description={description}>
          {children}
        </DrawerContent>
      </Drawer>
    </>
  );
}
