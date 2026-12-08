import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { PATHS, ROLE_PROFILE } from "@/src/config/paths";
import { readCurrentAccess, type AccessResult, type CurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";
import { ChangePasswordForm } from "@/src/features/accounts/authentication/password/components/change-password-form";
import { Icon } from "@/src/components/ui/icon";
import { Notice } from "@/src/components/ui/notice";
import { PageHeader } from "@/src/components/ui/page-header";
import { RetryButton } from "@/src/components/ui/retry-button";
import { Skeleton } from "@/src/components/ui/skeleton";
import panel from "@/src/components/ui/panel.module.css";
import { PERSONALISATION_SECTION_ID } from "../personalisation-section-id";
import { readPersonalisation } from "../queries/read-personalisation.server";
import { readProfile } from "../queries/read-profile.server";
import { AccountFactsSkeleton } from "./account-facts";
import { PersonalisationEditor, PersonalisationHeading } from "./personalisation-editor";
import { ProfileForm } from "./profile-form";
import styles from "./profile.module.css";

export function ProfileWorkspace({ children }: { children: ReactNode }) {
  return (
    <div className={styles.workspace}>
      <PageHeader title="Profile settings" description="Your name, account details and password." />
      {children}
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <>
      <p className="sr-only" role="status">Loading profile</p>
      <section className={panel.panel} aria-hidden="true">
        <div className={panel.panelHeader}><div className={styles.skeletonHeading}><Skeleton width="11rem" height="1lh" /></div></div>
        <div className={panel.panelBody}>
          <AccountFactsSkeleton />
        </div>
      </section>
      <section className={panel.panel} aria-hidden="true">
        <div className={panel.panelHeader}><div className={styles.skeletonHeading}><Skeleton width="5rem" height="1lh" /></div></div>
        <div className={`${panel.panelBody} ${styles.securityRow}`}>
          <div className={styles.securityLabel}><Skeleton width="5rem" height="1lh" /></div>
          <Skeleton width="var(--profile-action-width, 11rem)" height="var(--target)" />
        </div>
      </section>
    </>
  );
}

export async function readProfileAccess(): Promise<Exclude<AccessResult, { status: "sign-in-required" }>> {
  await connection();
  const result = await readCurrentAccess();
  if (result.status === "sign-in-required") redirect(`${PATHS.AUTH.SIGN_IN}?session=${result.reason}`);
  return result;
}

export function WorkspaceProfile({ role }: { role: CurrentAccess["role"] }) {
  return (
    <ProfileWorkspace>
      <Suspense fallback={<ProfileSkeleton />}>
        <ScopedProfile role={role} />
      </Suspense>
    </ProfileWorkspace>
  );
}

async function ScopedProfile({ role }: { role: CurrentAccess["role"] }) {
  const result = await readProfileAccess();
  if (result.status === "granted" && result.access.role !== role) redirect(ROLE_PROFILE[result.access.role]);
  return <ProfileContent result={result} />;
}

export async function ProfileContent({ result }: { result: Exclude<AccessResult, { status: "sign-in-required" }> }) {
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
        <ProfileForm fullName={profile.fullName} email={profile.email} role={profile.role} />
      </section>
      {result.access.role === "student" && (
        <section id={PERSONALISATION_SECTION_ID} className={panel.panel} aria-labelledby="interests-and-skills-heading">
          <div className={panel.panelHeader}>
            <PersonalisationHeading />
          </div>
          <div className={panel.panelBody}>
            <Suspense fallback={<p role="status">Loading interests and skills…</p>}>
              <ScopedPersonalisation />
            </Suspense>
          </div>
        </section>
      )}
      <ChangePasswordForm />
    </>
  );
}

async function ScopedPersonalisation() {
  const result = await readPersonalisation();
  if (result.status === "read") return <PersonalisationEditor {...result.lists} />;
  if (result.status === "denied") return <Notice>Sign in with an approved student account to view these entries.</Notice>;
  return (
    <div className={styles.notice}>
      <p role="alert">Interests and skills could not be loaded.</p>
      <RetryButton />
    </div>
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
