import "server-only";
import { z } from "zod";
import { readSignInAccessState } from "../sign-in";
import { readConfirmedIdentity, readSessionAfterEmptyAccess, type SignInRequired } from "@/src/features/accounts/access/require-current-access";
import {
  isAuthProviderUnavailable, isDatabasePermissionDenied, isProviderUnavailableStatus, isTerminalAuthSessionError,
} from "@/src/features/accounts/access/provider-errors";
import type { createClient } from "@/src/infrastructure/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

export const mfaCodeInput = z.object({ factorId: z.uuid(), code: z.string().regex(/^\d{6}$/) });

export async function readMfaState(client: Client): Promise<
  | { status: "admin" }
  | { status: "denied" }
  | SignInRequired
  | { status: "provider-unavailable" }
  | { status: "unavailable" }
  | { status: "challenge"; factorId: string }
> {
  const identity = await readConfirmedIdentity(client);
  if (identity.status === "expired") return { status: "sign-in-required", reason: "expired" };
  if (identity.status !== "verified") return { status: identity.status };

  const access = await readSignInAccessState(client);
  if (access.status !== "read") return access;
  const { state } = access;
  if (state === null) return readSessionAfterEmptyAccess(client);
  if (state === "admin") return { status: "admin" };
  if (state !== "mfa_required") return { status: "denied" };

  const factor = await client.rpc("current_administrator_factor");
  if (factor.error && isDatabasePermissionDenied(factor.error, factor.status)) return { status: "denied" };
  if (factor.error && isProviderUnavailableStatus(factor.status)) return { status: "provider-unavailable" };
  if (factor.error || !factor.data) return { status: "unavailable" };
  return { status: "challenge", factorId: factor.data };
}

export async function verifyTotp(
  client: Client,
  input: z.infer<typeof mfaCodeInput>,
): Promise<"verified" | "unavailable" | "provider-unavailable" | "invalid-code" | "challenge-expired" | SignInRequired> {
  const state = await readMfaState(client);
  if (state.status === "sign-in-required") return state;
  if (state.status === "provider-unavailable") return state.status;
  if (state.status !== "challenge" || state.factorId !== input.factorId) return "unavailable";

  const challenge = await client.auth.mfa.challenge({ factorId: state.factorId });
  if (isAuthProviderUnavailable(challenge.error)) return "provider-unavailable";
  if (isTerminalAuthSessionError(challenge.error)) return { status: "sign-in-required", reason: "expired" };
  const challengeId = z.uuid().safeParse(challenge.data?.id);
  if (challenge.error || !challengeId.success) return "unavailable";

  const result = await client.auth.mfa.verify({ ...input, challengeId: challengeId.data });
  if (isAuthProviderUnavailable(result.error)) return "provider-unavailable";
  if (isTerminalAuthSessionError(result.error)) return { status: "sign-in-required", reason: "expired" };
  if (result.error?.code === "mfa_challenge_expired") return "challenge-expired";
  if (result.error) return result.error.code === "mfa_verification_failed" ? "invalid-code" : "unavailable";

  const access = await readSignInAccessState(client);
  if (access.status === "provider-unavailable") return access.status;
  if (access.status !== "read") return "unavailable";
  if (access.state === "admin") return "verified";
  if (access.state === null) {
    const session = await readSessionAfterEmptyAccess(client);
    if (session.status === "sign-in-required") return session;
    if (session.status === "provider-unavailable") return session.status;
  }
  return "unavailable";
}
