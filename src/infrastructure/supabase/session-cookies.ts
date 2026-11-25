import type { CookieOptionsWithName } from "@supabase/ssr";
import { isChunkLike } from "@supabase/ssr";

const LOOPBACK_HOST = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;

export const SESSION_REFRESH_HEADER = "x-ecskwela-session-refresh";
export type SessionRefreshIssue = "expired" | "unavailable";

export function authCookieName(url: string): string {
  return `sb-${new URL(url).hostname.split(".")[0]}-auth-token`;
}

export function hasSessionCookie(cookies: readonly { name: string; value: string }[], name: string): boolean {
  return cookies.some((cookie) => Boolean(cookie.value) && isChunkLike(cookie.name, name));
}

export function isLoopbackHttp(headers: Headers): boolean {
  return headers.get("x-forwarded-proto") === "http"
    && LOOPBACK_HOST.test(headers.get("host") ?? "");
}

export function sessionCookieOptions(url: string, headers: Headers): CookieOptionsWithName {
  return {
    name: authCookieName(url),
    httpOnly: true,
    secure: !isLoopbackHttp(headers),
    sameSite: "lax",
  };
}
