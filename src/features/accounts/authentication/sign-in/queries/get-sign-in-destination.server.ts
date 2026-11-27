import "server-only";
import { PATHS, ROLE_HOME } from "@/src/config/paths";
import type { createClient } from "@/src/infrastructure/supabase/server";
import { isAuthProviderUnavailable } from "@/src/infrastructure/supabase/provider-errors";
import { readSignInAccessState } from "./read-sign-in-access-state.server";

type Client = Awaited<ReturnType<typeof createClient>>;
type SignInDestination =
  | (typeof ROLE_HOME)[keyof typeof ROLE_HOME]
  | typeof PATHS.AUTH.CONFIRM_EMAIL
  | typeof PATHS.AUTH.MFA
  | typeof PATHS.ACCOUNT.APPLICATION_STATUS
  | typeof PATHS.ACCOUNT.RESTRICTED;

export async function getSignInDestination(client: Client): Promise<SignInDestination | "provider-unavailable" | null> {
  const { data, error } = await client.auth.getUser();
  if (isAuthProviderUnavailable(error)) return "provider-unavailable";
  if (error || !data.user) return null;
  if (!data.user.email_confirmed_at) return PATHS.AUTH.CONFIRM_EMAIL;

  const access = await readSignInAccessState(client);
  if (access.status !== "read") return access.status === "provider-unavailable" ? access.status : null;
  switch (access.state) {
    case "student":
    case "professor":
    case "admin": return ROLE_HOME[access.state];
    case "pending":
    case "rejected": return PATHS.ACCOUNT.APPLICATION_STATUS;
    case "mfa_required": return PATHS.AUTH.MFA;
    case "restricted": return PATHS.ACCOUNT.RESTRICTED;
    default: return null;
  }
}
