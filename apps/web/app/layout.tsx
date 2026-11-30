import type { Metadata, Viewport } from "next";
import { Barlow_Condensed } from "next/font/google";
import { SwRegister } from "@/components/SwRegister";
import "./globals.css";

const barlow = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-barlow",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Layover - multi-flight trip planner",
  description:
    "Plan trips booked across multiple tickets: paste booking screenshots, get structured legs, layover math, and warnings automatically.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Layover",
  },
};

export const viewport: Viewport = {
  themeColor: "#0b1220",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={barlow.variable}>
      <body className="min-h-screen bg-paper font-sans text-ink antialiased">
        <div className="no-print airmail h-2" aria-hidden />
        {children}
        <SwRegister />
      </body>
    </html>
  );
}
