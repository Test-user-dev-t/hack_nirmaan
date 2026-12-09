import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import type { ReactNode } from "react";
import { PwaProvider } from "@/components/pwa/pwa-provider";
import { Toaster } from "@/components/ui/toast";
import { pwaColors } from "@/lib/pwa";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains-mono", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Nirmaan ImpactHub", template: "%s · Nirmaan ImpactHub" },
  description: "CSR project activity and progress tracking for Nirmaan",
  manifest: "/manifest.webmanifest",
  icons: { apple: { url: "/pwa/apple-touch-icon.png", sizes: "180x180" } },
  appleWebApp: { capable: true, title: "ImpactHub", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: pwaColors.theme },
    { media: "(prefers-color-scheme: dark)", color: pwaColors.darkTheme },
  ],
};

/** Root layout wrapping all routes. */
export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable}`}>
      <body className="min-h-screen font-sans text-[15px] antialiased">
        <PwaProvider>{children}</PwaProvider>
        <Toaster />
      </body>
    </html>
  );
}
