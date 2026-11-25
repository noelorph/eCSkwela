import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { AccountHeader } from "@/src/components/layout/account-header";
import "../styles/globals.css";
import "../styles/transitional.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "eCSkwela", template: "%s | eCSkwela" },
  description: "Personalised computer science learning paths",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Suspense fallback={<header className="account-site-header">eCSkwela</header>}>
          <AccountHeader />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
