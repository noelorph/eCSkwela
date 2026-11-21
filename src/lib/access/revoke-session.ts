import "server-only";
import { createClient as createApiClient } from "@supabase/supabase-js";
import { createClient } from "@/src/lib/supabase/server";

export async function revokeCurrentSession(): Promise<boolean> {
  const staged = await createClient({ deferCookieWrites: true });
  const { client, commitCookies } = staged;
  const { data: identity, error: identityError } = await client.auth.getUser();
  if (identityError || !identity.user) return false;

  const { data: session, error: sessionError } = await client.auth.getSession();
  if (sessionError || !session.session?.access_token) return false;

  const token = session.session.access_token;
  const { url, key } = staged;
  const verifier = createApiClient(url, key, { accessToken: async () => token });
  const before = await verifier.rpc("current_auth_session_is_live");
  if (before.error || before.data !== true) return false;

  const revocation = await client.auth.signOut({ scope: "local" });
  if (revocation.error) return false;

  const after = await verifier.rpc("current_auth_session_is_live");
  if (after.error || after.data !== false) return false;

  commitCookies();
  return true;
}
