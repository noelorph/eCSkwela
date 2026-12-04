import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PATHS } from "@/src/config/paths";
import { AuthPanel } from "@/src/features/accounts/authentication/components/auth-panel";
import { LoadingSpinner } from "@/src/components/ui/loading-spinner";
import { Notice } from "@/src/components/ui/notice";
import { RetryButton } from "@/src/components/ui/retry-button";
import { readPasswordRecoveryForm, recoveryCookie } from "@/src/features/accounts/authentication/password/recovery/password-recovery.server";
import { ResetForm } from "@/src/features/accounts/authentication/password/components/reset-form";

export const metadata = { title: "Choose a new password" };

export default function ResetPage() {
  return (
    <AuthPanel title="Choose a new password" description="Enter your new password, then enter it again to confirm.">
      <Suspense fallback={<LoadingSpinner status="Checking reset link" />}>
        <RecoveryContent />
      </Suspense>
    </AuthPanel>
  );
}

async function RecoveryContent() {
  await connection();
  const handle = (await cookies()).get(recoveryCookie)?.value;
  if (!handle) redirect(PATHS.AUTH.RESET_PASSWORD_INVALID);

  let formId: string | null;
  try {
    formId = await readPasswordRecoveryForm(handle);
  } catch {
    return (
      <>
        <Notice tone="danger" role="alert">We could not check your reset link. Try again.</Notice>
        <div data-phase-one-action="secondary"><RetryButton /></div>
      </>
    );
  }
  if (!formId) redirect(PATHS.AUTH.RESET_PASSWORD_INVALID);

  return <ResetForm key={formId} formId={formId} />;
}
