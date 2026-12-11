import { themeScript, themeToggleStyles } from "@/src/components/ui/theme";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountHeader } from "@/src/app/_components/account-header";
import { sidebarPreferenceScript } from "@/src/app/_components/sidebar-preference";
import { ToastProvider } from "@/src/components/ui/toast";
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
      suppressHydrationWarning
      lang="en"
      className={`${fontVariables} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script dangerouslySetInnerHTML={{ __html: sidebarPreferenceScript }} />
        <style>{themeToggleStyles}</style>
      </head>
      <body className="min-h-full flex flex-col">
        <ToastProvider>
          <Suspense fallback={<header className="account-site-header">eCSkwela</header>}>
            <AccountHeader />
          </Suspense>
          {children}
        </ToastProvider>
      </body>
    </html>
  );
}
