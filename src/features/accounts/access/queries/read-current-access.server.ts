import "server-only";
import type { User } from "@supabase/supabase-js";
import { createClient, hasAuthSessionCookie } from "@/src/infrastructure/supabase/server";
import {
  isAuthProviderUnavailable, isDatabasePermissionDenied, isProviderUnavailableStatus, isTerminalAuthSessionError,
} from "@/src/infrastructure/supabase/provider-errors";
import { readSignInAccessState } from "../../authentication/sign-in/queries/read-sign-in-access-state.server";

type Role = "student" | "professor" | "admin";

export type CurrentAccess = {
  client: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  email: string | undefined;
  role: Role;
};

export type SignInRequired = { status: "sign-in-required"; reason: "expired" | "unavailable" };

export type AccessResult =
  | { status: "granted"; access: CurrentAccess }
  | SignInRequired
  | { status: "denied"; reason?: "provider-unavailable" };

export async function readConfirmedIdentity(client: CurrentAccess["client"]): Promise<
  { status: "verified"; user: User } | { status: "expired" | "denied" | "provider-unavailable" }
> {
  if (client.sessionRefreshIssue === "unavailable") return { status: "provider-unavailable" };
  if (client.sessionRefreshIssue === "expired") return { status: "expired" };

  // getUser can clear the session before returning a terminal Auth error.
  const hadSession = await hasAuthSessionCookie();
  const { data, error } = await client.auth.getUser();
  if (isAuthProviderUnavailable(error)) return { status: "provider-unavailable" };
  if (error?.code === "session_expired" || (isTerminalAuthSessionError(error) && hadSession)) {
    return { status: "expired" };
  }
  if (error || !data.user?.email_confirmed_at) return { status: "denied" };
  return { status: "verified", user: data.user };
}

// Only call after verifying identity, when an empty projection could also mean access was denied.
export async function readSessionAfterEmptyAccess(client: CurrentAccess["client"]): Promise<
  SignInRequired | { status: "denied" } | { status: "provider-unavailable" }
> {
  const { data, error, status } = await client.rpc("current_auth_session_is_live");
  if (error && !isDatabasePermissionDenied(error, status) && isProviderUnavailableStatus(status)) {
    return { status: "provider-unavailable" };
  }
  if (!error && data === false) return { status: "sign-in-required", reason: "unavailable" };
  return { status: "denied" };
}

export async function requireCurrentAccess(
  operationClient?: CurrentAccess["client"],
): Promise<CurrentAccess | null> {
  const result = await readCurrentAccess(operationClient);
  return result.status === "granted" ? result.access : null;
}

export async function readCurrentAccess(operationClient?: CurrentAccess["client"]): Promise<AccessResult> {
  const client = operationClient ?? await createClient();
  const identity = await readConfirmedIdentity(client);
  if (identity.status === "expired") return { status: "sign-in-required", reason: "expired" };
  if (identity.status === "provider-unavailable") return { status: "denied", reason: identity.status };
  if (identity.status !== "verified") return { status: "denied" };

  const result = await readSignInAccessState(client);
  if (result.status === "provider-unavailable") return { status: "denied", reason: result.status };
  if (result.status !== "read") return { status: "denied" };
  const { state } = result;
  // Auth can still verify the identity after the database session has expired.
  if (state === null) return { status: "sign-in-required", reason: "unavailable" };
  if (state !== "student" && state !== "professor" && state !== "admin") {
    return { status: "denied" };
  }

  return { status: "granted", access: { client, userId: identity.user.id, email: identity.user.email, role: state } };
}
