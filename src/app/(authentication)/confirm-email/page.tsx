import { connection } from "next/server";
import { Suspense } from "react";
import { AuthPanel } from "@/src/features/accounts/authentication/components/auth-panel";
import { LoadingSpinner } from "@/src/components/ui/loading-spinner";
import { readConfirmationCooldown } from "@/src/features/accounts/applications/registration/server/confirmation-resend.server";
import { ResendForm } from "@/src/features/accounts/applications/registration/components/resend-form";

export const metadata = { title: "Check your email" };

export default function ConfirmEmailPage() {
  return (
    <AuthPanel title="Check your email"
      description="Use the confirmation link to verify your address. An administrator still needs to review your application.">
      <Suspense fallback={<LoadingSpinner status="Checking resend availability" />}>
        <ConfirmationResend />
      </Suspense>
    </AuthPanel>
  );
}

async function ConfirmationResend() {
  await connection();
  return <ResendForm initialRetry={await readConfirmationCooldown()} />;
}
