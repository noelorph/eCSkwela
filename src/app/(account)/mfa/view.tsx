import { PageTitle } from "@/src/components/ui/page-title";
import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { readMfaState } from "@/src/lib/access/mfa";
import { createClient } from "@/src/lib/supabase/server";

export function RecoveryGuidance() {
  return (
    <details>
      <summary>Lost your authenticator?</summary>
      <p>Meet the project owner in person with your university ID and confirm your account email. The owner retains no copy of your ID.</p>
      <p>The owner must revoke all of your sessions and confirm revocation before any factor reset. Owner-assisted factor reset is currently unavailable.</p>
    </details>
  );
}

export function MfaView({ view, children }: {
  view?: "challenge" | "lost";
  children?: (factorId: string) => ReactNode;
}) {
  return <Suspense fallback={<p role="status">Checking administrator access…</p>}>
    <MfaContent view={view}>{children}</MfaContent>
  </Suspense>;
}

async function MfaContent({ view, children }: {
  view?: "challenge" | "lost";
  children?: (factorId: string) => ReactNode;
}) {
  await connection();
  const state = await readMfaState(await createClient());
  if (state.status === "denied") redirect("/restricted");
  if (state.status === "admin") redirect("/admin");
  if (state.status === "unavailable") {
    return <main className="account-surface account-surface-auth">
      <PageTitle>Administrator verification</PageTitle>
      <p role="alert">Could not load your administrator authenticator. Contact the project owner for help.</p>
      <RecoveryGuidance />
    </main>;
  }
  if (!view) redirect("/mfa/challenge");
  return children?.(state.factorId);
}
