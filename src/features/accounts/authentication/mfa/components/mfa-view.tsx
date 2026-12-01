import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { PATHS } from "@/src/config/paths";
import { readMfaState } from "../queries/read-mfa-state.server";
import { RetryButton } from "@/src/components/ui/retry-button";
import { createClient } from "@/src/infrastructure/supabase/server";
import { AuthPanel } from "@/src/features/accounts/authentication/components/auth-panel";
import { Notice } from "@/src/components/ui/notice";
import styles from "./mfa.module.css";

export function MfaPanel({ title, description, children }: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return <AuthPanel title={title} description={description}>{children}</AuthPanel>;
}

export function RecoveryGuidance({ open = false }: { open?: boolean }) {
  return (
    <details className={styles.recovery} open={open || undefined}>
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
  return <Suspense fallback={
    <main className="grid place-items-center">
      <span className="action-spinner motion-reduce:animate-none!" aria-hidden="true" />
      <p className="sr-only" role="status">Checking administrator access…</p>
    </main>
  }>
    <MfaContent view={view}>{children}</MfaContent>
  </Suspense>;
}

async function MfaContent({ view, children }: {
  view?: "challenge" | "lost";
  children?: (factorId: string) => ReactNode;
}) {
  await connection();
  const state = await readMfaState(await createClient());
  if (state.status === "sign-in-required") redirect(`${PATHS.AUTH.SIGN_IN}?session=${state.reason}`);
  if (state.status === "denied") redirect(PATHS.ACCOUNT.RESTRICTED);
  if (state.status === "admin") redirect(PATHS.ADMIN.HOME);
  if (state.status === "provider-unavailable") {
    return <MfaPanel title="Administrator verification">
      <Notice tone="danger" role="alert">Administrator verification is temporarily unavailable.</Notice>
      <div data-phase-one-action="primary"><RetryButton /></div>
    </MfaPanel>;
  }
  if (state.status === "unavailable") {
    return <MfaPanel title="Administrator verification">
      <Notice tone="danger" role="alert">
        Could not load your administrator authenticator. Contact the project owner for help.
      </Notice>
      <RecoveryGuidance />
    </MfaPanel>;
  }
  if (!view) redirect(PATHS.AUTH.MFA_CHALLENGE);
  return children?.(state.factorId);
}
