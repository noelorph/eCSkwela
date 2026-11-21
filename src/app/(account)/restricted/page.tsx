import { PageTitle } from "@/src/components/ui/page-title";
import Link from "next/link";
import { SignOutForm } from "@/src/components/account/sign-out-form";

export const metadata = { title: "Account access restricted" };

export default function RestrictedPage() {
  return (
    <main className="account-surface">
      <PageTitle>This account cannot access approved features</PageTitle>
      <p>Use one of the available account actions below.</p>
      <Link href="/sign-in">Sign in</Link>
      <Link href="/forgot-password">Request password reset</Link>
      <SignOutForm />
    </main>
  );
}
