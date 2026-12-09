import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/toast";
import { AppTooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Nirmaan ImpactHub", template: "%s · Nirmaan ImpactHub" },
  description: "From commitments to measurable impact — CSR project delivery, verification, and donor reporting for Nirmaan.",
};

/** Root layout wrapping all routes. */
export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrains.variable}`}>
      <body className="min-h-screen font-sans text-[15px] antialiased">
        <AppTooltipProvider>
          {children}
          <Toaster />
        </AppTooltipProvider>
      </body>
    </html>
  );
}
