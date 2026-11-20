import Link from "next/link";
import { Suspense } from "react";
import { SignInForm } from "./sign-in-form";
import { SignInTitle } from "./sign-in-title";

const SESSION_MESSAGES = {
  expired: "Your session expired. Sign in again.",
  unavailable: "Your session is no longer available. Sign in again.",
};

export const metadata = { title: "Sign in" };

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <main className="account-surface account-surface-auth">
      <Suspense fallback={<h1>Sign in</h1>}>
        <Title searchParams={searchParams} />
      </Suspense>
      <SignInForm />
      <p><Link href="/forgot-password">Forgot password?</Link></p>
      <p><Link href="/register">Register</Link></p>
    </main>
  );
}

async function Title({ searchParams }: Pick<PageProps<"/sign-in">, "searchParams">) {
  const params = await searchParams;
  const session = params.session;
  const sessionMessage = session === "expired" || session === "unavailable" ? SESSION_MESSAGES[session] : undefined;
  return <SignInTitle sessionMessage={sessionMessage} passwordChanged={params.password === "changed"} />;
}
