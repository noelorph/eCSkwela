import "server-only";
import { readSignInAccessState } from "../../sign-in/queries/read-sign-in-access-state.server";
import { readConfirmedIdentity, readSessionAfterEmptyAccess, type SignInRequired } from "../../../access/queries/read-current-access.server";
import { isDatabasePermissionDenied, isProviderUnavailableStatus } from "@/src/infrastructure/supabase/provider-errors";
import type { createClient } from "@/src/infrastructure/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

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
