import { PageTitle } from "@/src/components/ui/page-title";
import { RetryButton } from "@/src/components/ui/retry-button";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { readPasswordRecoveryForm, recoveryCookie } from "@/src/lib/accounts/password-recovery";
import "@/src/styles/phase-one.css";
import { ResetForm } from "./reset-form";

export const metadata = { title: "Choose a new password" };

export default function ResetPage() {
  return (
    <main className="phase-one-page">
      <div className="phase-one-panel">
        <div className="phase-one-heading">
          <PageTitle>Choose a new password</PageTitle>
          <p>Enter your new password, then enter it again to confirm.</p>
        </div>
        <Suspense fallback={<p className="phase-one-notice" role="status">Checking reset link…</p>}>
          <RecoveryContent />
        </Suspense>
      </div>
    </main>
  );
}

async function RecoveryContent() {
  await connection();
  const handle = (await cookies()).get(recoveryCookie)?.value;
  if (!handle) redirect("/reset-password/invalid");

  let formId: string | null;
  try {
    formId = await readPasswordRecoveryForm(handle);
  } catch {
    return (
      <div className="phase-one-actions">
        <p className="phase-one-error-summary" role="alert">We could not check your reset link. Try again.</p>
        <div data-phase-one-action="secondary"><RetryButton /></div>
      </div>
    );
  }
  if (!formId) redirect("/reset-password/invalid");

  return <ResetForm key={formId} formId={formId} />;
}
