import type { Metadata } from "next";
import Image from "next/image";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import styles from "./offline.module.css";

export const metadata: Metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <main className={cn("grid min-h-dvh place-items-center px-4 py-8", styles.page)}>
      <Card className={cn("w-full max-w-sm space-y-6 px-6 py-8 shadow-none sm:p-8", styles.card)}>
        <div className="flex items-center gap-3">
          <Image src="/pwa/icon.svg" width={40} height={40} alt="" unoptimized />
          <p className="text-sm font-semibold">Nirmaan ImpactHub</p>
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">You’re offline</h1>
          <p className="text-sm leading-6">Check your internet connection and try again.</p>
        </div>
        <a
          href="/"
          className={cn(
            buttonVariants({ size: "lg" }),
            "h-auto min-h-11 w-full whitespace-normal px-4 py-2 text-center motion-reduce:transition-none motion-reduce:active:scale-none",
            styles.retry,
          )}
        >
          Open ImpactHub
        </a>
      </Card>
    </main>
  );
}
