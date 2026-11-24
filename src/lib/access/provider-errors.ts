import { isAuthRetryableFetchError, isAuthSessionMissingError } from "@supabase/supabase-js";
import type { AuthError } from "@supabase/supabase-js";

export function isProviderUnavailableStatus(status: number | undefined): boolean {
  return status === 0 || status === 429 || (status !== undefined && status >= 500);
}

export function isAuthProviderUnavailable(error: unknown): boolean {
  if (isAuthRetryableFetchError(error)) return true;
  if (typeof error !== "object" || error === null) return false;
  return ("name" in error && error.name === "AuthUnknownError") ||
    ("status" in error && typeof error.status === "number" && isProviderUnavailableStatus(error.status));
}

export function isTerminalAuthSessionError(error: AuthError | null): boolean {
  return isAuthSessionMissingError(error) || error?.code === "session_expired" ||
    error?.code === "refresh_token_not_found" || error?.code === "refresh_token_already_used";
}

export function isDatabasePermissionDenied(error: { code: string }, status: number): boolean {
  return status === 401 || status === 403 || error.code === "42501";
}
