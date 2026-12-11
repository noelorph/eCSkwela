import { createClient } from "@supabase/supabase-js";
import { expect, test, vi } from "vitest";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { reconcileExpiredCourseFileUploads } from "../file-reconciliation";

const origin = "https://storage.example.invalid";
const documentKey = "3ac0511e-15ec-4355-9d57-215ba546cef8/7a11f2e6-5a1b-4139-a632-d30dfca3cc49";
const mediaKey = "media/03ffbf23-c1df-486b-ad69-2040792aba73";

function provider(claim: Response, removal = Response.json([])) {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(claim).mockResolvedValueOnce(removal);
  const client = createClient<Database>(origin, "fixture-server-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch },
  });
  return { fetch, reconcile: () => reconcileExpiredCourseFileUploads(client) };
}

test("reconciliation removes only the reserved keys returned by the database through the private bucket API", async () => {
  const { fetch, reconcile } = provider(Response.json([{ object_key: documentKey }, { object_key: mediaKey }]));
  await expect(reconcile()).resolves.toBe(true);
  expect(fetch.mock.calls).toEqual([
    [expect.anything(), expect.objectContaining({ method: "POST" })],
    [expect.anything(), expect.objectContaining({
      method: "DELETE", body: JSON.stringify({ prefixes: [documentKey, mediaKey] }),
    })],
  ]);
  expect(fetch.mock.calls.map(([request]) => String(request))).toEqual([
    `${origin}/rest/v1/rpc/claim_expired_course_file_uploads`, `${origin}/storage/v1/object/private-course-files`,
  ]);
});

test("empty, invalid, or oversized claims never reach Storage", async () => {
  for (const [data, expected] of [
    [[], true], [[{ object_key: "other-bucket/not-a-receipt" }], false],
    [Array.from({ length: 21 }, () => ({ object_key: documentKey })), false],
  ] as const) {
    const { fetch, reconcile } = provider(Response.json(data));
    await expect(reconcile()).resolves.toBe(expected);
    expect(fetch).toHaveBeenCalledTimes(1);
  }
});

test("a failed Storage deletion is reported to the worker", async () => {
  const { fetch, reconcile } = provider(Response.json([{ object_key: documentKey }]), Response.json(
    { message: "Storage unavailable" }, { status: 503 },
  ));
  await expect(reconcile()).resolves.toBe(false);
  expect(fetch).toHaveBeenCalledTimes(2);
});
