import "server-only";
import { z } from "zod";
import { readSignInAccessState } from "../../sign-in/queries/read-sign-in-access-state.server";
import { readSessionAfterEmptyAccess, type SignInRequired } from "../../../access/queries/read-current-access.server";
import { isAuthProviderUnavailable, isTerminalAuthSessionError } from "@/src/infrastructure/supabase/provider-errors";
import type { createClient } from "@/src/infrastructure/supabase/server";
import { readMfaState } from "../queries/read-mfa-state.server";
import type { AuthenticatorCodeInput } from "../schemas/authenticator-code.schema";

type Client = Awaited<ReturnType<typeof createClient>>;

export async function verifyTotp(
  client: Client,
  input: AuthenticatorCodeInput,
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
