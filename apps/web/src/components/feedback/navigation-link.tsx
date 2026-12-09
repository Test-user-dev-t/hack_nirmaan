"use client";

import Link, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";

function PendingLink() {
  const { pending } = useLinkStatus();
  return pending ? <span hidden data-navigation-pending /> : null;
}

/** Reports navigation while the current screen is still visible. */
export function NavigationLink({ children, ...props }: ComponentProps<typeof Link>) {
  return <Link {...props}>{children}<PendingLink /></Link>;
}
