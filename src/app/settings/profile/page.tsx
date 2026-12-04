import { Suspense } from "react";
import { AppShell } from "@/src/app/_components/app-shell";
import { PublicFrame } from "@/src/app/_components/public-frame";
import { SidebarIdentity } from "@/src/app/_components/sidebar-identity";
import {
  ProfileContent, ProfileSkeleton, ProfileWorkspace, readProfileAccess,
} from "@/src/features/accounts/profile/components/profile-settings";
import styles from "@/src/features/accounts/profile/components/profile.module.css";

export const metadata = { title: "Profile settings" };

// Keep direct links working while the account's workspace is being resolved.
export default function ProfilePage() {
  return (
    <Suspense fallback={<AppShell><ProfileWorkspace><ProfileSkeleton /></ProfileWorkspace></AppShell>}>
      <ProfileFrame />
    </Suspense>
  );
}

async function ProfileFrame() {
  const result = await readProfileAccess();
  const content = (
    <ProfileWorkspace>
      <Suspense fallback={<ProfileSkeleton />}>
        <ProfileContent result={result} />
      </Suspense>
    </ProfileWorkspace>
  );
  if (result.status !== "granted") return <PublicFrame><main className={styles.fallback}>{content}</main></PublicFrame>;
  const { role } = result.access;
  return <AppShell role={role} identity={<SidebarIdentity role={role} />}>{content}</AppShell>;
}
