import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { requireCurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";
import { readProfile } from "@/src/features/accounts/profile/queries/read-profile.server";
import { AccountIdentity, type ShellAccount } from "./app-shell";
import { initials } from "./initials";
import type { AppRole } from "./navigation";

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

async function LoadedIdentity({ role }: { role: AppRole }) {
  // Session reads are request-time data; without this, prerendering hits the Supabase client's clock.
  await connection();
  return <AccountIdentity account={await readSidebarAccount()} role={role} />;
}

/** Streams the signed-in name and email into the sidebar; any role layout can pass this as `identity`. */
export function SidebarIdentity({ role }: { role: AppRole }) {
  return <Suspense fallback={<AccountIdentity account="loading" />}><LoadedIdentity role={role} /></Suspense>;
}
