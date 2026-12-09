import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { PwaProvider } from "@/components/pwa/pwa-provider";
import { Toaster } from "@/components/ui/toast";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Nirmaan CSR Tracker", template: "%s · Nirmaan CSR Tracker" },
  description: "CSR project activity and progress tracking for Nirmaan",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/icons/nirmaan-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/nirmaan-192.png", sizes: "192x192", type: "image/png" }],
  },
  appleWebApp: { capable: true, statusBarStyle: "default", title: "ImpactHub" },
};

export const viewport: Viewport = {
  themeColor: "#003c7a",
  colorScheme: "light",
};

/** Root layout wrapping all routes. */
export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans text-[15px] antialiased">
        <PwaProvider>
          {children}
          <Toaster />
        </PwaProvider>
      </body>
    </html>
  );
}
