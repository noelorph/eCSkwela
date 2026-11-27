import "server-only";
import { isDatabasePermissionDenied } from "@/src/infrastructure/supabase/provider-errors";
import type { CurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";

type Profile = { fullName: string; email: string; role: string };

export async function readProfile(access: CurrentAccess): Promise<Profile | null> {
  const { data, error, status } = await access.client.from("profiles")
    .select("full_name").eq("id", access.userId).single();
  if (error && isDatabasePermissionDenied(error, status)) return null;
  if (error || !data?.full_name || !access.email) throw new Error("Could not load your profile.");

  return { fullName: data.full_name, email: access.email, role: access.role };
}
