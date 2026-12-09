import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import type { ReactNode } from "react";
import { NavigationProgress } from "@/components/feedback/navigation-progress";
import { Toaster } from "@/components/ui/toast";
import "./globals.css";
import "../styles/motion.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains-mono", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Nirmaan ImpactHub", template: "%s · Nirmaan ImpactHub" },
  description: "CSR project activity and progress tracking for Nirmaan",
};

/** Root layout wrapping all routes. */
export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable}`}>
      <body className="min-h-screen font-sans text-[15px] antialiased">
        <NavigationProgress />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
