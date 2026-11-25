import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { AccountIdentity, AppShell, type ShellAccount } from "@/src/components/app-shell/app-shell";
import { initials } from "@/src/components/app-shell/initials";
import { requireCurrentAccess } from "@/src/lib/access/require-current-access";
import { readProfile } from "@/src/lib/accounts/profile";

// The name is optional: if the profile cannot be read, the sidebar shows the email only.
async function readSidebarAccount(): Promise<ShellAccount> {
  const access = await requireCurrentAccess();
  if (!access) return { fullName: null, initials: null, email: null };
  const email = access.email ?? null;
  try {
    const profile = await readProfile(access);
    const fullName = profile?.fullName ?? null;
    return { fullName, initials: fullName ? initials(fullName) || null : null, email };
  } catch (error) {
    unstable_rethrow(error);
    return { fullName: null, initials: null, email };
  }
}

async function SidebarIdentity() {
  // Session reads are request-time data; without this, prerendering hits the Supabase client's clock.
  await connection();
  return <AccountIdentity account={await readSidebarAccount()} />;
}

// Redesigned student routes. Pages here render content only; access checks stay in each page.
export default function RedesignedStudentLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell role="student" identity={<Suspense fallback={<AccountIdentity account="loading" />}><SidebarIdentity /></Suspense>}>
      {children}
    </AppShell>
  );
}
