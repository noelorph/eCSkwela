import { PageTitle } from "@/src/components/ui/page-title";
import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { readMfaState } from "@/src/lib/access/mfa";
import { RetryButton } from "@/src/components/ui/retry-button";
import { createClient } from "@/src/lib/supabase/server";
import "@/src/styles/phase-one.css";
import styles from "./mfa.module.css";

export function MfaPanel({ title, description, children }: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <main className="phase-one-page">
      <div className="phase-one-panel">
        <div className="phase-one-heading">
          <PageTitle>{title}</PageTitle>
          {description && <p>{description}</p>}
        </div>
        {children}
      </div>
    </main>
  );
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
    <MfaPanel title={view === "lost" ? "Authenticator recovery" : "Administrator verification"}>
      <p className="phase-one-notice" role="status">Checking administrator access…</p>
    </MfaPanel>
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
  if (state.status === "sign-in-required") redirect(`/sign-in?session=${state.reason}`);
  if (state.status === "denied") redirect("/restricted");
  if (state.status === "admin") redirect("/admin");
  if (state.status === "provider-unavailable") {
    return <MfaPanel title="Administrator verification">
      <p className="phase-one-error-summary" role="alert">Administrator verification is temporarily unavailable.</p>
      <div className="phase-one-actions" data-phase-one-action="primary"><RetryButton /></div>
    </MfaPanel>;
  }
  if (state.status === "unavailable") {
    return <MfaPanel title="Administrator verification">
      <div className="phase-one-actions">
        <p className="phase-one-error-summary" role="alert">
          Could not load your administrator authenticator. Contact the project owner for help.
        </p>
      </div>
      <RecoveryGuidance />
    </MfaPanel>;
  }
  if (!view) redirect("/mfa/challenge");
  return children?.(state.factorId);
}
