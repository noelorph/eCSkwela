import "server-only";
import type { createClient } from "@/src/infrastructure/supabase/server";
import { isAuthProviderUnavailable, isDatabasePermissionDenied, isProviderUnavailableStatus } from "../access/provider-errors";

type Client = Awaited<ReturnType<typeof createClient>>;
type SignInDestination = "/confirm-email" | "/application-status" | "/restricted" | "/student" | "/professor" | "/mfa" | "/admin";

export async function readSignInAccessState(client: Client): Promise<
  { status: "read"; state: string | null } | { status: "denied" | "provider-unavailable" }
> {
  const { data, error, status } = await client.rpc("sign_in_access_state");
  if (error) {
    if (!isDatabasePermissionDenied(error, status) && isProviderUnavailableStatus(status)) {
      return { status: "provider-unavailable" };
    }
    return { status: "denied" };
  }
  return data === null || typeof data === "string" ? { status: "read", state: data } : { status: "denied" };
}

export async function getSignInDestination(client: Client): Promise<SignInDestination | "provider-unavailable" | null> {
  const { data, error } = await client.auth.getUser();
  if (isAuthProviderUnavailable(error)) return "provider-unavailable";
  if (error || !data.user) return null;
  if (!data.user.email_confirmed_at) return "/confirm-email";

  const access = await readSignInAccessState(client);
  if (access.status !== "read") return access.status === "provider-unavailable" ? access.status : null;
  switch (access.state) {
    case "student": return "/student";
    case "professor": return "/professor";
    case "admin": return "/admin";
    case "pending":
    case "rejected": return "/application-status";
    case "mfa_required": return "/mfa";
    case "restricted": return "/restricted";
    default: return null;
  }
}
