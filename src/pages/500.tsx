import Head from "next/head";
import { PageLoadError, pageLoadErrorTitle } from "@/src/app/_components/page-load-error";

// Next serves this prebuilt document when a failure occurs outside the App Router boundary.
export default function ServerError() {
  return (
    <>
      <Head><title>{`${pageLoadErrorTitle} | eCSkwela`}</title></Head>
      <PageLoadError />
    </>
  );
}
