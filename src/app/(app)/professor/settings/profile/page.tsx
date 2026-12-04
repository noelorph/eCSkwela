import { WorkspaceProfile } from "@/src/features/accounts/profile/components/profile-settings";

export const metadata = { title: "Profile settings" };

export default function ProfilePage() {
  return <WorkspaceProfile role="professor" />;
}
