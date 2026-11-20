import { RetryButton } from "@/src/components/ui/retry-button";
import { PageTitle } from "@/src/components/ui/page-title";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { readCurrentAccess } from "@/src/lib/access/require-current-access";
import { readProfile } from "@/src/lib/accounts/profile";
import { AccountFacts } from "@/src/components/account/account-facts";
import { ChangePasswordForm } from "@/src/components/account/change-password-form";
import { ProfileForm } from "./profile-form";

export const metadata = { title: "Profile settings" };

export default function ProfilePage() {
  return <Suspense fallback={<p role="status">Loading profile…</p>}><ProfileContent /></Suspense>;
}

async function ProfileContent() {
  await connection();
  const result = await readCurrentAccess();
  if (result.status === "sign-in-required") redirect(`/sign-in?session=${result.reason}`);
  if (result.status !== "granted") {
    return <main className="account-surface"><PageTitle>Profile</PageTitle><p>Sign in with an approved account to view your profile.</p></main>;
  }
  let profile: Awaited<ReturnType<typeof readProfile>>;
  try {
    profile = await readProfile(result.access);
  } catch {
    return <main className="account-surface">
      <PageTitle>Profile</PageTitle>
      <p role="alert">Profile details could not be loaded.</p>
      <RetryButton />
    </main>;
  }

  return (
    <main className="account-surface">
      <PageTitle>Profile</PageTitle>
      <ProfileForm fullName={profile.fullName} />
      <AccountFacts email={profile.email} role={profile.role} />
      <ChangePasswordForm />
    </main>
  );
}
