import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { AppProviders } from "@/providers/AppProviders";
import "@/styles/tailwind.css";
import "@/styles/globals.scss";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
});

export const metadata: Metadata = {
  title: "Stockora — Retail Operations Suite",
  description:
    "Multi-tenant retail operations workspace for suppliers managing warehouse stock, retail orders, and fulfillment.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={geist.variable}>
      <body className="font-[family-name:var(--font-geist),system-ui,sans-serif] bg-[#f7f8fa] text-[#182233]">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
