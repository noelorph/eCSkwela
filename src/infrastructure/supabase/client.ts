import { createBrowserClient } from "@supabase/ssr";
import { getPublicSupabaseConfig } from "@/src/config/env";

export function createClient() {
  const { url, publishableKey } = getPublicSupabaseConfig();
  return createBrowserClient(url, publishableKey);
}
