import "server-only";
import { createHash, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createRecoveryAuthClient } from "@/src/lib/supabase/server";
import { passwordResetSchema } from "@/src/lib/validation/password";

export const recoveryCookie = "ecskwela-password-recovery";
export const recoveryCookiePath = "/reset-password";
const RECOVERY_LIFETIME_SECONDS = 600;
const MAX_PENDING_RECOVERIES = 256;

type Recovery = {
  client: SupabaseClient;
  userId: string;
  formId: string;
  expiresAt: number;
  timeout: NodeJS.Timeout;
};

const runtime = globalThis as typeof globalThis & {
  ecskwelaPasswordRecovery?: { active: Map<string, Recovery>; verifying: Set<string> };
};
// The prototype runs one Next.js process. A restart invalidates every pending form.
const { active, verifying } = (runtime.ecskwelaPasswordRecovery ??= {
  active: new Map(),
  verifying: new Set(),
});

async function closeSession(client: SupabaseClient): Promise<void> {
  try {
    const { error } = await client.auth.signOut({ scope: "local" });
    if (!error) return;
  } catch {
    // A failed provider response cannot restore an already consumed recovery.
  }
  console.warn("Could not confirm revocation of the password recovery session");
}

function removeRecovery(handle: string, recovery: Recovery): void {
  active.delete(handle);
  clearTimeout(recovery.timeout);
}

export async function beginPasswordRecovery(
  tokenHash: string,
): Promise<{ handle: string; maxAge: number } | null> {
  const fingerprint = createHash("sha256").update(tokenHash).digest("hex");
  if (verifying.has(fingerprint) || verifying.size + active.size >= MAX_PENDING_RECOVERIES) return null;

  verifying.add(fingerprint);
  try {
    const client = createRecoveryAuthClient();
    const { data, error } = await client.auth.verifyOtp({ type: "recovery", token_hash: tokenHash });
    if (error || !data.session || !data.user) return null;

    const now = Date.now();
    const providerExpiresAt = (data.session.expires_at ?? 0) * 1000;
    const maxAge = Math.min(RECOVERY_LIFETIME_SECONDS, Math.floor((providerExpiresAt - now) / 1000));
    if (maxAge <= 0) {
      await closeSession(client);
      return null;
    }

    const handle = randomUUID();
    const timeout = setTimeout(() => {
      active.delete(handle);
      void closeSession(client);
    }, maxAge * 1000);
    timeout.unref();
    active.set(handle, { client, userId: data.user.id, formId: randomUUID(), expiresAt: now + maxAge * 1000, timeout });
    return { handle, maxAge };
  } catch {
    console.warn("Password recovery verification did not complete");
    return null;
  } finally {
    verifying.delete(fingerprint);
  }
}

async function validateRecovery(handle: string): Promise<Recovery | null> {
  const recovery = active.get(handle);
  if (!recovery || recovery.expiresAt <= Date.now()) return null;

  try {
    const { data, error } = await recovery.client.auth.getUser();
    if (!error && data.user?.id === recovery.userId && active.get(handle) === recovery && recovery.expiresAt > Date.now()) {
      return recovery;
    }
  } catch {
    console.warn("Password recovery session validation did not complete");
  }
  return null;
}

export async function readPasswordRecoveryForm(handle: string): Promise<string | null> {
  return (await validateRecovery(handle))?.formId ?? null;
}

export async function replaceRecoveredPassword(
  handle: string,
  formId: unknown,
  input: unknown,
): Promise<"invalid-link" | "invalid-password" | "changed" | "failed"> {
  if (typeof formId !== "string" || active.get(handle)?.formId !== formId) return "invalid-link";
  const recovery = await validateRecovery(handle);
  if (!recovery || active.get(handle) !== recovery || recovery.expiresAt <= Date.now()) return "invalid-link";

  const password = passwordResetSchema.safeParse(input);
  if (!password.success) return "invalid-password";

  // Claim synchronously before the provider call so parallel submissions cannot both write.
  removeRecovery(handle, recovery);
  try {
    const { error } = await recovery.client.auth.updateUser({ password: password.data.password });
    return error ? "failed" : "changed";
  } catch {
    console.warn("Password recovery update did not complete");
    return "failed";
  } finally {
    await closeSession(recovery.client);
  }
}
