import { Link } from "@/src/components/ui/navigation-link";
import { Suspense } from "react";
import { PATHS } from "@/src/config/paths";
import { AuthPanel } from "@/src/features/accounts/authentication/components/auth-panel";
import frame from "@/src/features/accounts/authentication/components/public-frame.module.css";
import text from "@/src/components/ui/text.module.css";
import { SignInForm } from "@/src/features/accounts/authentication/sign-in/components/sign-in-form";
import { SignInTitle } from "@/src/features/accounts/authentication/sign-in/components/sign-in-title";

const SESSION_MESSAGES = {
  expired: "Your session expired. Sign in again.",
  unavailable: "Your session is no longer available. Sign in again.",
};

export const metadata = { title: "Sign in" };
const description = "Sign in to your eCSkwela account.";

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <AuthPanel
      heading={
        <Suspense fallback={<div className={frame.heading}><h1>Sign in</h1><p>{description}</p></div>}>
          <Title searchParams={searchParams} />
        </Suspense>
      }
      footer={
        <nav className={frame.footer} style={{ border: 0, padding: 0, inlineSize: "100%" }} aria-label="Account access">
          <Link className={text.textLink} href={PATHS.AUTH.FORGOT_PASSWORD}>Forgot password?</Link>
          <Link className={text.textLink} href={PATHS.AUTH.REGISTER}>Register</Link>
        </nav>
      }>
      <SignInForm />
    </AuthPanel>
  );
}

async function Title({ searchParams }: Pick<PageProps<"/sign-in">, "searchParams">) {
  const params = await searchParams;
  const session = params.session;
  const sessionMessage = session === "expired" || session === "unavailable" ? SESSION_MESSAGES[session] : undefined;
  return <SignInTitle description={description} sessionMessage={sessionMessage} passwordChanged={params.password === "changed"} />;
}
