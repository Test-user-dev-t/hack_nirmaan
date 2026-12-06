import type { Metadata } from "next";
import { Inter } from "next/font/google";
import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/toast";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Nirmaan CSR Tracker", template: "%s · Nirmaan CSR Tracker" },
  description: "CSR project activity and progress tracking for Nirmaan",
};

/** Root layout wrapping all routes. */
export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen font-sans text-[15px] antialiased">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
