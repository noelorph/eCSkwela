import { afterEach, expect, test, vi } from "vitest";
import { createClient } from "../supabase/client";

afterEach(() => {
  vi.unstubAllEnvs();
});

test("NFR-SEC-02 reports missing browser credentials before creating a Supabase client", () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://fixture.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", undefined);

  expect(() => createClient()).toThrow("Supabase browser credentials are missing.");
});
