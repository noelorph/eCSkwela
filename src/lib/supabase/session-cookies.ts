import type { CookieOptionsWithName } from "@supabase/ssr";

const LOOPBACK_HOST = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;

export function authCookieName(url: string): string {
  return `sb-${new URL(url).hostname.split(".")[0]}-auth-token`;
}

export function sessionCookieOptions(url: string, headers: Headers): CookieOptionsWithName {
  const isLoopbackHttp = headers.get("x-forwarded-proto") === "http"
    && LOOPBACK_HOST.test(headers.get("host") ?? "");

  return {
    name: authCookieName(url),
    httpOnly: true,
    secure: !isLoopbackHttp,
    sameSite: "lax",
  };
}
