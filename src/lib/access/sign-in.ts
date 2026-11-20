import "server-only";
import type { createClient } from "@/src/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;
type SignInDestination = "/confirm-email" | "/application-status" | "/restricted" | "/student" | "/professor" | "/mfa" | "/admin";

export async function getSignInAccessState(client: Client): Promise<string | null> {
  const { data, error } = await client.rpc("sign_in_access_state");
  return !error && typeof data === "string" ? data : null;
}

export async function getSignInDestination(client: Client): Promise<SignInDestination | null> {
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return null;
  if (!data.user.email_confirmed_at) return "/confirm-email";

  switch (await getSignInAccessState(client)) {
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
