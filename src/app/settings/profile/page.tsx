import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { PATHS } from "@/src/config/paths";
import { AppShell } from "@/src/app/_components/app-shell";
import { PublicFrame } from "@/src/app/_components/public-frame";
import { SidebarIdentity } from "@/src/app/_components/sidebar-identity";
import { readCurrentAccess, type AccessResult } from "@/src/features/accounts/access/queries/read-current-access.server";
import { readProfile } from "@/src/features/accounts/profile/queries/read-profile.server";
import { AccountFacts } from "@/src/features/accounts/profile/components/account-facts";
import { ChangePasswordForm } from "@/src/features/accounts/authentication/password/components/change-password-form";
import { ProfileForm } from "@/src/features/accounts/profile/components/profile-form";
import { Icon } from "@/src/components/ui/icon";
import { Notice } from "@/src/components/ui/notice";
import { PageHeader } from "@/src/components/ui/page-header";
import { RetryButton } from "@/src/components/ui/retry-button";
import panel from "@/src/components/ui/panel.module.css";
import styles from "@/src/features/accounts/profile/components/profile.module.css";

export const metadata = { title: "Profile settings" };

const loading = <Notice role="status">Loading profile…</Notice>;

// The frame depends on the signed-in role, so the whole page streams after the access check.
export default function ProfilePage() {
  return (
    <Suspense fallback={<PublicFrame><main className={styles.fallback}>{loading}</main></PublicFrame>}>
      <ProfileFrame />
    </Suspense>
  );
}

async function ProfileFrame() {
  await connection();
  const result = await readCurrentAccess();
  if (result.status === "sign-in-required") redirect(`${PATHS.AUTH.SIGN_IN}?session=${result.reason}`);
  const content: ReactNode = (
    <div className={styles.workspace}>
      <PageHeader title="Profile settings" description="Your name, account details and password." />
      <Suspense fallback={loading}>
        <ProfileContent result={result} />
      </Suspense>
    </div>
  );
  if (result.status !== "granted") return <PublicFrame><main className={styles.fallback}>{content}</main></PublicFrame>;
  return <AppShell role={result.access.role} identity={<SidebarIdentity />}>{content}</AppShell>;
}

async function ProfileContent({ result }: { result: Exclude<AccessResult, { status: "sign-in-required" }> }) {
  if (result.status === "denied" && result.reason === "provider-unavailable") return <ProfileUnavailable />;
  if (result.status !== "granted") return <ProfileDenied />;
  let profile: Awaited<ReturnType<typeof readProfile>>;
  try {
    profile = await readProfile(result.access);
  } catch {
    return <ProfileUnavailable />;
  }
  if (!profile) return <ProfileDenied />;

  return (
    <>
      <section className={panel.panel} aria-labelledby="personal-information-heading">
        <div className={panel.panelHeader}>
          <h2 id="personal-information-heading"><Icon name="user" />Personal information</h2>
        </div>
        <div className={`${panel.panelBody} ${styles.personalInformation}`}>
          <ProfileForm fullName={profile.fullName} />
          <AccountFacts email={profile.email} role={profile.role} />
        </div>
      </section>
      <ChangePasswordForm />
    </>
  );
}

function ProfileDenied() {
  return <Notice>Sign in with an approved account to view your profile.</Notice>;
}

function ProfileUnavailable() {
  return (
    <div className={styles.notice}>
      <p role="alert">Profile details could not be loaded.</p>
      <div className={styles.actions} data-phase-one-action="secondary"><RetryButton /></div>
    </div>
  );
}
