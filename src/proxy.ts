import { createServerClient, isChunkLike, type SetAllCookies } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isAuthProviderUnavailable, isTerminalAuthSessionError } from "@/src/infrastructure/supabase/provider-errors";
import { getPublicSupabaseConfig } from "./config/env";
import { authCookieName, hasSessionCookie, SESSION_REFRESH_HEADER, sessionCookieOptions } from "./infrastructure/supabase/session-cookies";

export async function proxy(request: NextRequest) {
  const { url, publishableKey } = getPublicSupabaseConfig();
  const name = authCookieName(url);
  const hadSession = hasSessionCookie(request.cookies.getAll(), name);
  const updates: Parameters<SetAllCookies>[0] = [];
  const responseHeaders = new Headers();

  const supabase = createServerClient(
    url,
    publishableKey,
    {
      cookieOptions: sessionCookieOptions(url, request.headers),
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          Object.entries(headers).forEach(([name, value]) =>
            responseHeaders.set(name, value),
          );
          updates.push(...cookiesToSet);
        },
      },
    },
  );

  const { error } = await supabase.auth.getClaims();
  const providerUnavailable = isAuthProviderUnavailable(error);
  const removesSession = hadSession && !hasSessionCookie(updates, name) &&
    updates.some((cookie) => isChunkLike(cookie.name, name) && !cookie.value);
  // The SDK may clear expired cookies on a rate limit. Keep the original session for retry.
  const preserveSession = removesSession && providerUnavailable;
  const cookiesToWrite = preserveSession ? updates.filter((cookie) => !isChunkLike(cookie.name, name)) : updates;
  for (const { name, value, options } of cookiesToWrite) {
    if (options.maxAge === 0) request.cookies.delete(name);
    else request.cookies.set(name, value);
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete(SESSION_REFRESH_HEADER);
  if (preserveSession) {
    requestHeaders.set(SESSION_REFRESH_HEADER, "unavailable");
  } else if (hadSession && !hasSessionCookie(request.cookies.getAll(), name) && isTerminalAuthSessionError(error)) {
    requestHeaders.set(SESSION_REFRESH_HEADER, "expired");
  }

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  // Next.js can reparse cookies during a redirect and drop Max-Age=0.
  for (const { name, value, options } of cookiesToWrite) {
    response.cookies.set(name, value, options.maxAge === 0 ? { ...options, expires: new Date(0) } : options);
  }
  responseHeaders.forEach((value, name) => response.headers.set(name, value));
  return response;
}

export const config = {
  // The authenticated upload handler must see the original stream before Next.js buffers it.
  matcher: ["/((?!auth/(?:confirm|recovery)(?:/|$)|api/files/uploads(?:/|$)|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
