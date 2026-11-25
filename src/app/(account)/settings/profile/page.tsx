import { RetryButton } from "@/src/components/ui/retry-button";
import { PageTitle } from "@/src/components/ui/page-title";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { readCurrentAccess } from "@/src/features/accounts/access/require-current-access";
import { readProfile } from "@/src/features/accounts/profile/profile.server";
import { AccountFacts } from "@/src/features/accounts/profile/account-facts";
import { ChangePasswordForm } from "@/src/features/accounts/authentication/change-password-form";
import { ProfileForm } from "@/src/features/accounts/profile/profile-form";
import "@/src/styles/phase-one.css";
import styles from "@/src/features/accounts/profile/profile.module.css";

export const metadata = { title: "Profile settings" };

export default function ProfilePage() {
  return (
    <main className="phase-one-page">
      <div className={styles.workspace}>
        <div className="phase-one-heading">
          <PageTitle>Profile settings</PageTitle>
        </div>
        <Suspense fallback={
          <div className={`phase-one-panel ${styles.notice}`}>
            <p role="status">Loading profile…</p>
          </div>
        }>
          <ProfileContent />
        </Suspense>
      </div>
    </main>
  );
}

async function ProfileContent() {
  await connection();
  const result = await readCurrentAccess();
  if (result.status === "sign-in-required") redirect(`/sign-in?session=${result.reason}`);
  if (result.status === "denied" && result.reason === "provider-unavailable") return <ProfileUnavailable />;
  if (result.status !== "granted") {
    return <ProfileDenied />;
  }
  let profile: Awaited<ReturnType<typeof readProfile>>;
  try {
    profile = await readProfile(result.access);
  } catch {
    return <ProfileUnavailable />;
  }
  if (!profile) return <ProfileDenied />;

  return (
    <>
      <section className={`phase-one-panel ${styles.personalInformation}`} aria-labelledby="personal-information-heading">
        <h2 id="personal-information-heading">Personal information</h2>
        <ProfileForm fullName={profile.fullName} />
        <AccountFacts email={profile.email} role={profile.role} />
      </section>
      <ChangePasswordForm />
    </>
  );
}

function ProfileDenied() {
  return <div className={`phase-one-panel ${styles.notice}`}>
    <p>Sign in with an approved account to view your profile.</p>
  </div>;
}

function ProfileUnavailable() {
  return <div className={`phase-one-panel ${styles.notice}`}>
    <p role="alert">Profile details could not be loaded.</p>
    <div className={styles.actions} data-phase-one-action="secondary"><RetryButton /></div>
  </div>;
}
