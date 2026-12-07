"use client";

import { themeScript, themeToggleStyles } from "@/src/components/ui/theme";
import { PageLoadError, pageLoadErrorTitle } from "./_components/page-load-error";
import { fontVariables } from "../styles/fonts";
import "../styles/globals.css";

export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html suppressHydrationWarning lang="en" className={fontVariables}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <style>{themeToggleStyles}</style>
        <title>{`${pageLoadErrorTitle} | eCSkwela`}</title>
      </head>
      <body><PageLoadError retry={retry} /></body>
    </html>
  );
}
