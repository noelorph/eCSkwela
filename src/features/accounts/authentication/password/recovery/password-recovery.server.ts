import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { isAuthSessionMissingError, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { getPasswordRecoveryEncryptionKey } from "@/src/config/env.server";
import { PATHS } from "@/src/config/paths";
import { createIsolatedAuthClient, updatePasswordWithAccessToken } from "@/src/infrastructure/supabase/server";
import { passwordResetSchema } from "../schemas/password.schema";

export const recoveryCookie = "ecskwela-password-recovery";
export const recoveryCookiePath = PATHS.AUTH.RESET_PASSWORD;

const handlePattern = /^[A-Za-z0-9_-]{43}$/;
const sealedSessionPattern = /^[A-Za-z0-9_-]{38,8192}$/;
const ivBytes = 12;
const tagBytes = 16;
const credentialsSchema = z.object({
  accessToken: z.string().min(1),
  userId: z.string().min(1),
});
const recoveryRecordSchema = z.object({
  form_id: z.uuid(),
  sealed_session: z.string().regex(sealedSessionPattern),
  expires_at: z.iso.datetime({ offset: true }),
});

type RecoveryCredentials = z.infer<typeof credentialsSchema>;
type RecoveryRecord = z.infer<typeof recoveryRecordSchema>;

function digest(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function recoveryEncryptionKey(handle: string): Buffer {
  const configuredKey = getPasswordRecoveryEncryptionKey();
  if (!configuredKey || !handlePattern.test(configuredKey)) {
    throw new Error("Password recovery encryption key is missing or invalid");
  }
  const key = Buffer.from(configuredKey, "base64url");
  if (key.toString("base64url") !== configuredKey) {
    throw new Error("Password recovery encryption key is invalid");
  }
  // A shared server secret and the browser's opaque handle are both needed.
  return createHmac("sha256", key).update(handle).digest();
}

function sealSession(key: Buffer, credentials: RecoveryCredentials): string {
  const iv = randomBytes(ivBytes);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(credentials)), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64url");
}

function unsealSession(key: Buffer, sealedSession: string): RecoveryCredentials {
  const bytes = Buffer.from(sealedSession, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, ivBytes));
  decipher.setAuthTag(bytes.subarray(ivBytes, ivBytes + tagBytes));
  const plaintext = Buffer.concat([decipher.update(bytes.subarray(ivBytes + tagBytes)), decipher.final()]);
  const credentials: unknown = JSON.parse(plaintext.toString("utf8"));
  return credentialsSchema.parse(credentials);
}

async function closeSession(client: SupabaseClient, accessToken: string): Promise<void> {
  try {
    const { error } = await client.auth.admin.signOut(accessToken, "local");
    if (!error || error.code === "session_not_found" || error.code === "user_not_found") return;
  } catch {
    // A failed provider response cannot restore an already consumed recovery.
  }
  console.warn("Could not confirm revocation of the password recovery session");
}

export async function beginPasswordRecovery(
  tokenHash: string,
): Promise<{ handle: string; maxAge: number } | null> {
  try {
    const handle = randomBytes(32).toString("base64url");
    const key = recoveryEncryptionKey(handle);
    const client = createIsolatedAuthClient();
    const { data, error } = await client.auth.verifyOtp({ type: "recovery", token_hash: tokenHash });
    if (error || !data.session || !data.user) return null;

    const accessToken = data.session.access_token;
    let stored = false;
    try {
      const result = await createIsolatedAuthClient(accessToken).rpc("store_password_recovery", {
        target_handle_digest: digest(handle),
        target_token_fingerprint: digest(tokenHash),
        target_form_id: randomUUID(),
        target_sealed_session: sealSession(key, { accessToken, userId: data.user.id }),
      });
      if (result.error) throw new Error("Recovery store did not accept the session");
      if (typeof result.data !== "string") return null;

      const maxAge = Math.floor((Date.parse(result.data) - Date.now()) / 1000);
      if (!Number.isFinite(maxAge) || maxAge <= 0) return null;

      stored = true;
      return { handle, maxAge };
    } finally {
      if (!stored) await closeSession(client, accessToken);
    }
  } catch {
    console.warn("Password recovery verification did not complete");
    return null;
  }
}

async function loadRecovery(client: SupabaseClient, handle: string, handleDigest: string, formId?: string): Promise<{
  recovery: RecoveryRecord;
  credentials: RecoveryCredentials;
} | null> {
  const { data, error } = await client.rpc("read_password_recovery", { target_handle_digest: handleDigest }).maybeSingle();
  if (error) throw new Error("Recovery store lookup did not complete");
  if (!data) return null;
  const recovery = recoveryRecordSchema.parse(data);
  const expiresAt = Date.parse(recovery.expires_at);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now() ||
      (formId !== undefined && formId !== recovery.form_id)) return null;

  const key = recoveryEncryptionKey(handle);
  let credentials: RecoveryCredentials;
  try {
    credentials = unsealSession(key, recovery.sealed_session);
  } catch {
    return null;
  }
  const identity = await client.auth.getUser(credentials.accessToken);
  if (identity.error) {
    if (isAuthSessionMissingError(identity.error) || identity.error.code === "session_not_found" ||
        identity.error.code === "session_expired" || identity.error.code === "user_not_found" ||
        identity.error.code === "bad_jwt") return null;
    throw new Error("Recovery session lookup did not complete");
  }
  if (identity.data.user?.id !== credentials.userId || expiresAt <= Date.now()) return null;
  return { recovery, credentials };
}

export async function readPasswordRecoveryForm(handle: string): Promise<string | null> {
  if (!handlePattern.test(handle)) return null;
  const result = await loadRecovery(createIsolatedAuthClient(), handle, digest(handle));
  return result?.recovery.form_id ?? null;
}

export async function replaceRecoveredPassword(
  handle: string,
  formId: unknown,
  input: unknown,
): Promise<"invalid-link" | "invalid-password" | "retry" | "changed" | "failed"> {
  if (!handlePattern.test(handle) || typeof formId !== "string") return "invalid-link";

  let claimStarted = false;
  try {
    const client = createIsolatedAuthClient();
    const handleDigest = digest(handle);
    const result = await loadRecovery(client, handle, handleDigest, formId);
    if (!result) return "invalid-link";
    const { recovery, credentials } = result;

    const password = passwordResetSchema.safeParse(input);
    if (!password.success) return "invalid-password";

    const claimClient = createIsolatedAuthClient(credentials.accessToken);
    claimStarted = true;
    const claim = await claimClient.rpc("claim_password_recovery", {
      target_handle_digest: handleDigest,
      target_form_id: formId,
    });
    if (claim.error || typeof claim.data !== "boolean") throw new Error("Recovery store claim did not complete");
    if (!claim.data) return "invalid-link";

    try {
      if (Date.parse(recovery.expires_at) <= Date.now()) return "invalid-link";
      const changed = await updatePasswordWithAccessToken(credentials.accessToken, password.data.password);
      return changed ? "changed" : "failed";
    } finally {
      await closeSession(client, credentials.accessToken);
    }
  } catch {
    console.warn("Password recovery update did not complete");
    return claimStarted ? "failed" : "retry";
  }
}
