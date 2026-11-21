import { PageTitle } from "@/src/components/ui/page-title";
import { readConfirmationCooldown } from "@/src/lib/accounts/confirmation-resend";
import { connection } from "next/server";
import { Suspense } from "react";
import "@/src/styles/phase-one.css";
import { ResendForm } from "./resend-form";

export const metadata = { title: "Check your email" };

export default function ConfirmEmailPage() {
  return (
    <main className="phase-one-page">
      <div className="phase-one-panel">
        <div className="phase-one-heading">
          <PageTitle>Check your email</PageTitle>
          <p>Use the confirmation link to verify your address. An administrator still needs to review your application.</p>
        </div>
        <Suspense fallback={<p className="phase-one-notice" role="status">Checking resend availability…</p>}>
          <ConfirmationResend />
        </Suspense>
      </div>
    </main>
  );
}

async function ConfirmationResend() {
  await connection();
  return <ResendForm initialRetry={await readConfirmationCooldown()} />;
}
