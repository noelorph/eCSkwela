import { PageTitle } from "@/src/components/ui/page-title";
import { RetryButton } from "@/src/components/ui/retry-button";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { readPasswordRecoveryForm, recoveryCookie } from "@/src/lib/accounts/password-recovery";
import { ResetForm } from "./reset-form";

export const metadata = { title: "Choose a new password" };

export default function ResetPage() {
  return <Suspense fallback={<p role="status">Checking reset link…</p>}><RecoveryContent /></Suspense>;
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
      <main className="account-surface account-surface-auth">
        <PageTitle>Choose a new password</PageTitle>
        <p role="alert">We could not check your reset link. Try again.</p>
        <RetryButton />
      </main>
    );
  }
  if (!formId) redirect("/reset-password/invalid");

  return (
    <main className="account-surface account-surface-auth">
      <PageTitle>Choose a new password</PageTitle>
      <ResetForm key={formId} formId={formId} />
    </main>
  );
}
