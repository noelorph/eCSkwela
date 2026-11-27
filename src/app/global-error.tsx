"use client";

import { PageLoadError, pageLoadErrorTitle } from "./_components/page-load-error";
import { fontVariables } from "../styles/fonts";
import "../styles/globals.css";

export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en" className={fontVariables}>
      <head><title>{`${pageLoadErrorTitle} | eCSkwela`}</title></head>
      <body><PageLoadError retry={retry} /></body>
    </html>
  );
}
