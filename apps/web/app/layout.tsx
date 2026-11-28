import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Layover - multi-flight trip planner",
  description:
    "Plan trips booked across multiple tickets: paste booking screenshots, get structured legs, layover math, and warnings automatically.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
