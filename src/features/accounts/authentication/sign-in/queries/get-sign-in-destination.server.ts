import "server-only";
import type { createClient } from "@/src/infrastructure/supabase/server";
import { isAuthProviderUnavailable } from "@/src/infrastructure/supabase/provider-errors";
import { readSignInAccessState } from "./read-sign-in-access-state.server";

type Client = Awaited<ReturnType<typeof createClient>>;
type SignInDestination = "/confirm-email" | "/application-status" | "/restricted" | "/student" | "/professor" | "/mfa" | "/admin";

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
