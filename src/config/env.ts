// Next.js inlines direct references to public environment variables at build time.
export function getPublicSupabaseUrl(): string | undefined {
  return process.env.NEXT_PUBLIC_SUPABASE_URL;
}

export function getPublicSupabaseConfig(): { url: string; publishableKey: string } {
  const url = getPublicSupabaseUrl();
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) throw new Error("Supabase browser credentials are missing.");
  return { url, publishableKey };
}
