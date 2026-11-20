import { PageTitle } from "@/src/components/ui/page-title";
import Link from "next/link";
import { ResetRequestForm } from "./reset-request-form";

export const metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return (
    <main className="account-surface account-surface-auth">
      <PageTitle>Reset your password</PageTitle>
      <p>Enter the email address you used for your account.</p>
      <ResetRequestForm />
      <Link href="/sign-in">Return to sign-in</Link>
    </main>
  );
}
