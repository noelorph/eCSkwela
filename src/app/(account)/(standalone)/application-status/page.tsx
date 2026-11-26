import { Suspense } from "react";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { z } from "zod";
import { createClient } from "@/src/infrastructure/supabase/server";
import { readConfirmedIdentity, readSessionAfterEmptyAccess } from "@/src/features/accounts/access/require-current-access";
import { isDatabasePermissionDenied } from "@/src/features/accounts/access/provider-errors";
import { SignOutForm } from "@/src/features/accounts/authentication/sign-out-form";
import { RetryButton } from "@/src/components/ui/retry-button";
import { RefreshStatusButton } from "@/src/features/accounts/applications/refresh-status-button";
import { AuthPanel } from "@/src/features/accounts/authentication/auth-panel";
import { ButtonLink } from "@/src/components/ui/button";
import { StatusChip } from "@/src/components/ui/status-chip";
import styles from "@/src/features/accounts/applications/application-status.module.css";

const applicantRole = z.enum(["student", "professor"]);
const applicationStatus = z.strictObject({
  requested_role: applicantRole,
  status: z.enum(["pending", "approved", "rejected"]),
  approved_role: applicantRole.nullable(),
  rejection_reason: z.string().nullable(),
}).refine(({ requested_role, status, approved_role, rejection_reason }) =>
  (status === "approved" ? approved_role === requested_role : approved_role === null)
  && (status === "rejected" || rejection_reason === null),
);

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
        <Suspense fallback={<p className={styles.copy} role="status">Checking your application…</p>}>
          <ApplicationStatus />
        </Suspense>
      </div>
    </AuthPanel>
  );
}

async function ApplicationStatus() {
  await connection();
  const client = await createClient();
  const identity = await readConfirmedIdentity(client);
  if (identity.status === "expired") redirect("/sign-in?session=expired");
  if (identity.status === "provider-unavailable") return <StatusUnavailable />;
  if (identity.status !== "verified") redirect("/restricted");

  const { data, error, status: queryStatus } = await client
    .rpc("current_application_status")
    .maybeSingle();
  if (error) {
    if (isDatabasePermissionDenied(error, queryStatus)) redirect("/restricted");
    return <StatusUnavailable />;
  }
  if (data === null) {
    const session = await readSessionAfterEmptyAccess(client);
    if (session.status === "provider-unavailable") return <StatusUnavailable />;
    if (session.status === "sign-in-required") redirect(`/sign-in?session=${session.reason}`);
    redirect("/restricted");
  }
  const application = applicationStatus.safeParse(data);
  if (!application.success) redirect("/restricted");
  const { requested_role: requestedRole, status, approved_role: role, rejection_reason: reason } = application.data;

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
          <ButtonLink variant="primary" href={`/${role}`}>Continue</ButtonLink>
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
