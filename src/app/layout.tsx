import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountHeader } from "@/src/app/_components/account-header";
import { fontVariables } from "../styles/fonts";
import "../styles/globals.css";
import "../styles/transitional.css";

export const metadata: Metadata = {
  title: { default: "eCSkwela", template: "%s | eCSkwela" },
  description: "Personalised computer science learning paths",
  icons: { icon: "/favicon.ico" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${fontVariables} h-full antialiased`}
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
