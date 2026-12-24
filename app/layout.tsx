import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "WorkOS SSO + Neon example",
  description: "WorkOS SSO with users, organizations, and sessions in Lakebase Postgres",
};

// Typed directly instead of with Next's generated LayoutProps, so `tsc` passes
// before the first `next build`.
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-neutral-900 antialiased">{children}</body>
    </html>
  );
}
