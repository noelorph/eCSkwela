import "server-only";
import { createHash } from "node:crypto";
import { createIsolatedAuthClient } from "@/src/infrastructure/supabase/server";

const MAX_CONFIRMATIONS_IN_FLIGHT = 256;
const confirming = new Set<string>();

export async function confirmEmail(tokenHash: string): Promise<boolean> {
  // shortcut: only guards this process, use a shared guard before running multiple instances.
  const fingerprint = createHash("sha256").update(tokenHash).digest("hex");
  if (confirming.has(fingerprint) || confirming.size >= MAX_CONFIRMATIONS_IN_FLIGHT) {
    return false;
  }

  confirming.add(fingerprint);
  try {
    const client = createIsolatedAuthClient();
    const { data, error } = await client.auth.verifyOtp({ type: "signup", token_hash: tokenHash });
    if (data.session) {
      const revocation = await client.auth.signOut({ scope: "local" }).catch(() => ({ error: true }));
      if (revocation.error) console.warn("Could not confirm revocation of the email confirmation session");
    }
    return !error && Boolean(data.user?.email_confirmed_at);
  } catch {
    console.warn("Email confirmation did not complete");
    return false;
  } finally {
    confirming.delete(fingerprint);
  }
}
