import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { RegisterServiceWorker } from "@/components/register-sw";
import { Ambient } from "@/components/layout/ambient";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "Xperts CRM", template: "%s | Xperts CRM" },
  description: "Marketing performance, finances and AI agents in one place.",
  applicationName: "Xperts CRM",
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
  appleWebApp: { capable: true, title: "Xperts", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#f4f7fd",
  width: "device-width",
  initialScale: 1,
  // Lets the layout use the full screen on phones with a notch; safe areas are padded in CSS.
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-dvh antialiased">
        <Ambient />
        {children}
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
