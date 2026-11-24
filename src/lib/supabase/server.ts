import { createServerClient, type SetAllCookies } from "@supabase/ssr";
import { createClient as createApiClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import {
  authCookieName, hasSessionCookie, SESSION_REFRESH_HEADER, sessionCookieOptions, type SessionRefreshIssue,
} from "./session-cookies";

type Client = ReturnType<typeof createServerClient> & { readonly sessionRefreshIssue?: SessionRefreshIssue };
type DeferredClient = {
  client: Client;
  commitCookies: () => void;
  clearSessionCookies: () => void;
  url: string;
  key: string;
};

function getServerCredentials(): { url: string; key: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Supabase browser credentials are missing.");
  return { url, key };
}

export function createIsolatedAuthClient(accessToken?: string): SupabaseClient {
  const { url, key } = getServerCredentials();
  return createApiClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : undefined,
  });
}

export async function updatePasswordWithAccessToken(accessToken: string, password: string): Promise<boolean> {
  const { url, key } = getServerCredentials();
  // A recovery update must use the original access token without the SDK's automatic refresh.
  const response = await fetch(new URL("/auth/v1/user", url), {
    method: "PUT",
    headers: {
      apikey: key,
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ password }),
    cache: "no-store",
    redirect: "error",
  });
  return response.ok;
}

export async function hasAuthSessionCookie(): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return false;
  const name = authCookieName(url);
  return hasSessionCookie((await cookies()).getAll(), name);
}

function isSessionCookie(name: string, sessionName: string): boolean {
  return name === sessionName || name.startsWith(`${sessionName}.`);
}

export async function createClient(options: { deferCookieWrites: true }): Promise<DeferredClient>;
export async function createClient(): Promise<Client>;
export async function createClient(options?: { deferCookieWrites: true }): Promise<Client | DeferredClient> {
  const [cookieStore, requestHeaders] = await Promise.all([cookies(), headers()]);
  const { url, key } = getServerCredentials();
  const cookieOptions = sessionCookieOptions(url, requestHeaders);

  const deferred: Parameters<SetAllCookies>[0] = [];
  function writeCookies(cookiesToSet: Parameters<SetAllCookies>[0]) {
    for (const { name, value, options: cookieOptions } of cookiesToSet) {
      cookieStore.set(name, value, cookieOptions);
    }
  }

  const client: Client = createServerClient(url, key, {
    cookieOptions,
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        if (options?.deferCookieWrites) {
          deferred.push(...cookiesToSet);
          return;
        }
        try {
          writeCookies(cookiesToSet);
        } catch {
          // Server Components cannot write cookies; the proxy refreshes them.
        }
      },
    },
  });

  // Proxy's request-local signal can only stop identity verification.
  const issue = requestHeaders.get(SESSION_REFRESH_HEADER);
  if (issue === "expired" || issue === "unavailable") Object.assign(client, { sessionRefreshIssue: issue });
  if (!options?.deferCookieWrites) return client;
  return {
    client, url, key,
    commitCookies: () => writeCookies(deferred),
    clearSessionCookies() {
      const sessionName = authCookieName(url);
      for (const { name } of cookieStore.getAll()) {
        if (isSessionCookie(name, sessionName)) {
          cookieStore.set({ ...cookieOptions, name, value: "", path: "/", maxAge: 0 });
        }
      }
    },
  };
}
