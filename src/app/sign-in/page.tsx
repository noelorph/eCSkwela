import Link from "next/link";
import { Suspense } from "react";
import "@/src/styles/phase-one.css";
import { SignInForm } from "./sign-in-form";
import { SignInTitle } from "./sign-in-title";

const SESSION_MESSAGES = {
  expired: "Your session expired. Sign in again.",
  unavailable: "Your session is no longer available. Sign in again.",
};

export const metadata = { title: "Sign in" };
const description = "Sign in to your eCSkwela account.";

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <main className="phase-one-page">
      <div className="phase-one-panel">
        <Suspense fallback={<div className="phase-one-heading"><h1>Sign in</h1><p>{description}</p></div>}>
          <Title searchParams={searchParams} />
        </Suspense>
        <SignInForm />
        <nav className="phase-one-links" aria-label="Account access">
          <Link className="phase-one-link" href="/forgot-password">Forgot password?</Link>
          <Link className="phase-one-link" href="/register">Register</Link>
        </nav>
      </div>
    </main>
  );
}

async function Title({ searchParams }: Pick<PageProps<"/sign-in">, "searchParams">) {
  const params = await searchParams;
  const session = params.session;
  const sessionMessage = session === "expired" || session === "unavailable" ? SESSION_MESSAGES[session] : undefined;
  return <SignInTitle description={description} sessionMessage={sessionMessage} passwordChanged={params.password === "changed"} />;
}
