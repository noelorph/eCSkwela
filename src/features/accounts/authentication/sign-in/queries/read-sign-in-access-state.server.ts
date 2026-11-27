import "server-only";
import type { createClient } from "@/src/infrastructure/supabase/server";
import { isDatabasePermissionDenied, isProviderUnavailableStatus } from "@/src/infrastructure/supabase/provider-errors";

type Client = Awaited<ReturnType<typeof createClient>>;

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
