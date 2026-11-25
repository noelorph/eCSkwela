import { connection } from "next/server";
import { Suspense } from "react";
import { AuthPanel } from "@/src/features/accounts/authentication/auth-panel";
import { Notice } from "@/src/components/ui/notice";
import { readConfirmationCooldown } from "@/src/features/accounts/applications/confirmation-resend";
import { ResendForm } from "@/src/features/accounts/applications/resend-form";

export const metadata = { title: "Check your email" };

export default function ConfirmEmailPage() {
  return (
    <AuthPanel title="Check your email"
      description="Use the confirmation link to verify your address. An administrator still needs to review your application.">
      <Suspense fallback={<Notice role="status">Checking resend availability…</Notice>}>
        <ConfirmationResend />
      </Suspense>
    </AuthPanel>
  );
}

async function ConfirmationResend() {
  await connection();
  return <ResendForm initialRetry={await readConfirmationCooldown()} />;
}
