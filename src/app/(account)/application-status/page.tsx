import { PageTitle } from "@/src/components/ui/page-title";
import { Suspense } from "react";
import Link from "next/link";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getSignInAccessState } from "@/src/lib/access/sign-in";
import { createClient } from "@/src/lib/supabase/server";
import { SignOutForm } from "@/src/components/account/sign-out-form";
import { RetryButton } from "@/src/components/ui/retry-button";
import { RefreshStatusButton } from "./refresh-status-button";
import "@/src/styles/phase-one.css";
import styles from "./application-status.module.css";

async function refreshApplicationStatus() {
  "use server";
  refresh();
}

export const metadata = { title: "Application status" };

export default function ApplicationStatusPage() {
  return (
    <main className="phase-one-page">
      <div className={`phase-one-panel ${styles.panel}`}>
        <div className="phase-one-heading">
          <PageTitle>Application status</PageTitle>
        </div>
        <Suspense fallback={<p className={styles.copy} role="status">Checking your application…</p>}>
          <ApplicationStatus />
        </Suspense>
      </div>
    </main>
  );
}

async function ApplicationStatus() {
  await connection();
  const client = await createClient();
  const { data: identity, error: identityError } = await client.auth.getUser();
  if (identityError || !identity.user?.email_confirmed_at) redirect("/restricted");

  const state = await getSignInAccessState(client);
  const role = state === "student" || state === "professor" ? state : null;
  if (!role && state !== "pending" && state !== "rejected") redirect("/restricted");

  const { data: application, error: applicationError } = await client
    .from("account_applications")
    .select("requested_role, status")
    .eq("profile_id", identity.user.id)
    .maybeSingle();
  if (applicationError) {
    return (
      <>
        <p role="alert">Application status could not be loaded.</p>
        <div className={styles.actions} data-phase-one-action="primary">
          <RetryButton />
        </div>
      </>
    );
  }
  if (!application || application.status !== (role ? "approved" : state)) {
    redirect("/restricted");
  }
  if (application.requested_role !== "student" && application.requested_role !== "professor") {
    redirect("/restricted");
  }
  if (role && role !== application.requested_role) redirect("/restricted");

  const status = role ? "Approved" : state === "pending" ? "Pending review" : "Rejected";
  const rejection = state === "rejected" ? await client.rpc("applicant_rejection_reason") : null;
  const reason = rejection && !rejection.error && typeof rejection.data === "string"
    ? rejection.data
    : null;

  return (
    <>
      <p className={styles.copy}>
        {state === "pending" && (
          <>Your {application.requested_role} application is pending review. We’ll let you know when a decision is available.</>
        )}
        {state === "rejected" && "Your application was not approved."}
        {role && <>Your application is approved. You can continue to your {role} home.</>}
      </p>
      <dl className={styles.facts}>
        <div>
          <dt>Requested role</dt>
          <dd>{application.requested_role === "student" ? "Student" : "Professor"}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd aria-live="polite">
            <span className={styles.status} data-status={application.status}>{status}</span>
          </dd>
        </div>
      </dl>
      {reason && <p className={styles.reason}>{reason}</p>}
      <div className={styles.actions}>
        {role ? (
          <Link data-phase-one-action="primary" href={`/${role}`}>Continue</Link>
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
