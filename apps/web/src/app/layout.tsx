import type { Metadata, Viewport } from "next";
import { Inter, Source_Serif_4 } from "next/font/google";
import type { ReactNode } from "react";
import { PwaProvider } from "@/components/pwa/pwa-provider";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { Toaster } from "@/components/ui/toast";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
/** For page titles and headline figures only; the interface itself uses Inter. */
const display = Source_Serif_4({ subsets: ["latin"], variable: "--font-display-serif", display: "swap", weight: ["500", "600"] });

const APP_NAME = "Nirmaan ImpactHub";

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: "Track Nirmaan's CSR projects from field activity to funder report, using approved data only.",
  applicationName: APP_NAME,
  appleWebApp: { capable: true, title: "ImpactHub", statusBarStyle: "default" },
  formatDetection: { telephone: false, email: false, address: false },
  // A signed-in tool: never indexed, and shared links show one generic card (no project data).
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Never block pinch-zoom. "cover" lets the layout pad itself around the notch and home bar.
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f6f8" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0f16" },
  ],
};

/** Root layout wrapping all routes. */
export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en-IN" className={`${inter.variable} ${display.variable}`} suppressHydrationWarning>
      <body className="min-h-screen bg-canvas font-sans text-[15px] text-ink antialiased">
        <ThemeProvider>
          <PwaProvider>
            {children}
            <Toaster />
          </PwaProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
