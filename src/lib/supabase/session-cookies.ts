import type { CookieOptionsWithName } from "@supabase/ssr";

const LOOPBACK_HOST = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;

export function authCookieName(url: string): string {
  return `sb-${new URL(url).hostname.split(".")[0]}-auth-token`;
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
