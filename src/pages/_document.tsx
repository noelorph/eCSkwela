import { themeScript, themeToggleStyles } from "@/src/components/ui/theme";
import { Head, Html, Main, NextScript } from "next/document";

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <style>{themeToggleStyles}</style>
      </Head>
      <body><Main /><NextScript /></body>
    </Html>
  );
}
