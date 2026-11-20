import "server-only";
import { z } from "zod";
import { getSignInAccessState } from "./sign-in";
import type { createClient } from "@/src/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

export const mfaCodeInput = z.object({ factorId: z.uuid(), code: z.string().regex(/^\d{6}$/) });

export async function readMfaState(client: Client): Promise<
  | { status: "admin" }
  | { status: "denied" }
  | { status: "unavailable" }
  | { status: "challenge"; factorId: string }
> {
  const user = await client.auth.getUser();
  if (user.error || !user.data.user?.email_confirmed_at) return { status: "denied" };
  const state = await getSignInAccessState(client);
  if (state === "admin") return { status: "admin" };
  if (state !== "mfa_required") return { status: "denied" };

  const factor = await client.rpc("current_administrator_factor");
  if (factor.error || !factor.data) return { status: "unavailable" };
  return { status: "challenge", factorId: factor.data };
}

export async function verifyTotp(
  client: Client,
  input: z.infer<typeof mfaCodeInput>,
): Promise<"verified" | "unavailable" | "invalid-code"> {
  const state = await readMfaState(client);
  if (state.status !== "challenge" || state.factorId !== input.factorId) return "unavailable";

  const challenge = await client.auth.mfa.challenge({ factorId: state.factorId });
  const challengeId = z.uuid().safeParse(challenge.data?.id);
  if (challenge.error || !challengeId.success) return "unavailable";

  const result = await client.auth.mfa.verify({ ...input, challengeId: challengeId.data });
  if (result.error) return "invalid-code";
  return await getSignInAccessState(client) === "admin" ? "verified" : "unavailable";
}
