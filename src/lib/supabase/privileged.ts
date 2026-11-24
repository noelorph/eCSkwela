import "server-only";
import { createAdminClient } from "@supabase/server/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

function getPrivilegedStorageConfig(): { url: string; key: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serverUrl = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !serverUrl || url.replace(/\/$/, "") !== serverUrl.replace(/\/$/, "") ||
    !key || !/^sb_secret_[\w-]+$/.test(key)) {
    throw new Error("Private Storage credentials are missing or invalid.");
  }

  return { url, key };
}

function privateFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const timeout = AbortSignal.timeout(45_000);
  return fetch(input, {
    ...init,
    cache: "no-store",
    redirect: "error",
    signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
  });
}

export function createPrivilegedClient(): SupabaseClient<Database> {
  const { url, key } = getPrivilegedStorageConfig();
  return createAdminClient<Database>({
    env: { url, secretKeys: { default: key } },
    supabaseOptions: {
      global: {
        fetch: privateFetch,
      },
    },
  });
}


// Storage SDK download exposes a stream but hides the upstream status and Range headers.
export function fetchPrivateCourseObject(
  objectKey: string, signal: AbortSignal, range?: string,
): Promise<Response> {
  const { url, key } = getPrivilegedStorageConfig();
  const object = new URL(
    `/storage/v1/object/authenticated/private-course-files/${objectKey.split("/").map(encodeURIComponent).join("/")}`,
    url,
  );
  const headers = new Headers({ apikey: key, "Accept-Encoding": "identity" });
  if (range) headers.set("Range", range);
  return privateFetch(object, { headers, signal });
}
