import "server-only";
import { isAuthRetryableFetchError, isAuthSessionMissingError } from "@supabase/supabase-js";
import type { AuthError } from "@supabase/supabase-js";
import { createClient, hasAuthSessionCookie } from "@/src/lib/supabase/server";

type Role = "student" | "professor" | "admin";

export type CurrentAccess = {
  client: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  email: string | undefined;
  role: Role;
};

type AccessResult =
  | { status: "granted"; access: CurrentAccess }
  | { status: "sign-in-required"; reason: "expired" | "unavailable" }
  | { status: "denied"; reason?: "provider-unavailable" };

export function isAuthProviderUnavailable(error: AuthError | null): boolean {
  // The Auth SDK leaves the status unset when it cannot read an error response.
  return error?.name === "AuthUnknownError" || isAuthRetryableFetchError(error) ||
    error?.status === 429 || (error?.status ?? 0) >= 500;
}

export async function requireCurrentAccess(
  operationClient?: CurrentAccess["client"],
): Promise<CurrentAccess | null> {
  const result = await readCurrentAccess(operationClient);
  return result.status === "granted" ? result.access : null;
}

export async function readCurrentAccess(operationClient?: CurrentAccess["client"]): Promise<AccessResult> {
  const client = operationClient ?? await createClient();
  const { data, error } = await client.auth.getUser();
  if (error || !data.user?.email_confirmed_at) {
    if (error?.code === "session_expired" || (isAuthSessionMissingError(error) && await hasAuthSessionCookie())) {
      return { status: "sign-in-required", reason: "expired" };
    }
    if (isAuthProviderUnavailable(error)) {
      return { status: "denied", reason: "provider-unavailable" };
    }
    return { status: "denied" };
  }

  const { data: state, error: accessError, status } = await client.rpc("sign_in_access_state");
  if (accessError && (status === 0 || status === 429 || status >= 500)) {
    return { status: "denied", reason: "provider-unavailable" };
  }
  // Auth can still verify the identity after the database session has expired.
  if (!accessError && state === null) return { status: "sign-in-required", reason: "unavailable" };
  if (accessError || (state !== "student" && state !== "professor" && state !== "admin")) {
    return { status: "denied" };
  }

  return { status: "granted", access: { client, userId: data.user.id, email: data.user.email, role: state } };
}
