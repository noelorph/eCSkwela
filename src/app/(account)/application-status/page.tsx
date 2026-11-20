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

async function refreshApplicationStatus() {
  "use server";
  refresh();
}

export const metadata = { title: "Application status" };

export default function ApplicationStatusPage() {
  return <Suspense fallback={<p role="status">Checking your application…</p>}><ApplicationStatus /></Suspense>;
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
    return <main className="account-surface">
      <PageTitle>Application status</PageTitle>
      <p role="alert">Application status could not be loaded.</p>
      <RetryButton />
    </main>;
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
    <main className="account-surface">
      <PageTitle>Application status</PageTitle>
      <dl>
        <dt>Requested role</dt>
        <dd>{application.requested_role === "student" ? "Student" : "Professor"}</dd>
        <dt>Status</dt>
        <dd className={state === "pending" ? "account-pending" : undefined}>{status}</dd>
      </dl>
      {state === "pending" && <p>Your {application.requested_role} application is pending review. We’ll let you know when a decision is available.</p>}
      {state === "rejected" && <>
        <p>Your application was not approved.</p>
        {reason && <p>{reason}</p>}
      </>}
      {role && <p>Your application is approved. You can continue to your {role} home.</p>}
      {role ? <Link href={`/${role}`}>Continue</Link> : (
        <form action={refreshApplicationStatus}>
          <RefreshStatusButton />
        </form>
      )}
      <SignOutForm />
    </main>
  );
}
