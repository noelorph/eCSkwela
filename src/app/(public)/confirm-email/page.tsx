import { PageTitle } from "@/src/components/ui/page-title";
import { readConfirmationCooldown } from "@/src/lib/accounts/confirmation-resend";
import { connection } from "next/server";
import { Suspense } from "react";
import { ResendForm } from "./resend-form";

export const metadata = { title: "Check your email" };

export default function ConfirmEmailPage() {
  return (
    <main className="account-surface account-surface-auth">
      <PageTitle>Check your email</PageTitle>
      <p>Use the confirmation link to verify your address. An administrator still needs to review your application.</p>
      <Suspense><ConfirmationResend /></Suspense>
    </main>
  );
}

async function ConfirmationResend() {
  await connection();
  return <ResendForm initialRetry={await readConfirmationCooldown()} />;
}
