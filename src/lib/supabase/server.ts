import { createServerClient, type SetAllCookies } from "@supabase/ssr";
import { createClient as createApiClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import { authCookieName, sessionCookieOptions } from "./session-cookies";

type Client = ReturnType<typeof createServerClient>;
type DeferredClient = { client: Client; commitCookies: () => void; url: string; key: string };

function getServerCredentials(): { url: string; key: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Supabase browser credentials are missing.");
  return { url, key };
}

export function createRecoveryAuthClient(): SupabaseClient {
  const { url, key } = getServerCredentials();
  return createApiClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export async function hasAuthSessionCookie(): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return false;
  const name = authCookieName(url);
  return (await cookies()).getAll().some((cookie) =>
    cookie.value && (cookie.name === name || cookie.name.startsWith(`${name}.`)),
  );
}

export async function createClient(options: { deferCookieWrites: true }): Promise<DeferredClient>;
export async function createClient(): Promise<Client>;
export async function createClient(options?: { deferCookieWrites: true }): Promise<Client | DeferredClient> {
  const [cookieStore, requestHeaders] = await Promise.all([cookies(), headers()]);
  const { url, key } = getServerCredentials();

  const deferred: Parameters<SetAllCookies>[0] = [];
  function writeCookies(cookiesToSet: Parameters<SetAllCookies>[0]) {
    for (const { name, value, options: cookieOptions } of cookiesToSet) {
      cookieStore.set(name, value, cookieOptions);
    }
  }

  const client = createServerClient(url, key, {
    cookieOptions: sessionCookieOptions(url, requestHeaders),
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

  if (!options?.deferCookieWrites) return client;
  return { client, url, key, commitCookies: () => writeCookies(deferred) };
}
