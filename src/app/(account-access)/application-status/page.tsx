import { Suspense } from "react";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PATHS, ROLE_HOME } from "@/src/config/paths";
import { SignOutForm } from "@/src/features/accounts/authentication/sessions/components/sign-out-form";
import { LoadingSpinner } from "@/src/components/ui/loading-spinner";
import { RetryButton } from "@/src/components/ui/retry-button";
import { RefreshStatusButton } from "@/src/features/accounts/applications/status/components/refresh-status-button";
import { readApplicationStatus } from "@/src/features/accounts/applications/status/queries/read-application-status.server";
import { AuthPanel } from "@/src/features/accounts/authentication/components/auth-panel";
import { ButtonLink } from "@/src/components/ui/button";
import { StatusChip } from "@/src/components/ui/status-chip";
import styles from "@/src/features/accounts/applications/status/components/application-status.module.css";

const statusTones = { pending: "warning", approved: "success", rejected: "danger" } as const;

const statusLabels = {
  pending: "Pending review",
  approved: "Approved",
  rejected: "Rejected",
};

async function refreshApplicationStatus() {
  "use server";
  refresh();
}

export const metadata = { title: "Application status" };

export default function ApplicationStatusPage() {
  return (
    <AuthPanel title="Application status">
      <div className={styles.panel}>
        <Suspense fallback={<LoadingSpinner status="Checking your application" />}>
          <ApplicationStatus />
        </Suspense>
      </div>
    </AuthPanel>
  );
}

async function ApplicationStatus() {
  await connection();
  const result = await readApplicationStatus();
  if (result.status === "sign-in-required") redirect(`${PATHS.AUTH.SIGN_IN}?session=${result.reason}`);
  if (result.status === "provider-unavailable") return <StatusUnavailable />;
  if (result.status === "denied") redirect(PATHS.ACCOUNT.RESTRICTED);
  const { requested_role: requestedRole, status, approved_role: role, rejection_reason: reason } = result.application;

  return (
    <>
      <p className={styles.copy}>
        {status === "pending" && (
          <>Your {requestedRole} application is pending review. We’ll let you know when a decision is available.</>
        )}
        {status === "rejected" && "Your application was not approved."}
        {role && <>Your application is approved. You can continue to your {role} home.</>}
      </p>
      <dl className={styles.facts}>
        <div>
          <dt>Requested role</dt>
          <dd>{requestedRole === "student" ? "Student" : "Professor"}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd aria-live="polite">
            <StatusChip tone={statusTones[status]}>{statusLabels[status]}</StatusChip>
          </dd>
        </div>
      </dl>
      {reason && <p className={styles.reason}>{reason}</p>}
      <div className={styles.actions}>
        {role ? (
          <ButtonLink variant="primary" href={ROLE_HOME[role]}>Continue</ButtonLink>
        ) : (
          <form data-phase-one-action="primary" action={refreshApplicationStatus}>
            <RefreshStatusButton />
          </form>
        )}
        <div className={styles.signOut} data-phase-one-action="secondary">
          <SignOutForm />
        </div>
      </div>
    </>
  );
}

function StatusUnavailable() {
  return <>
    <p role="alert">Application status could not be loaded.</p>
    <div className={styles.actions} data-phase-one-action="primary"><RetryButton /></div>
  </>;
}
