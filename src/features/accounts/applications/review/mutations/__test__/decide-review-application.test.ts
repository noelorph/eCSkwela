import type { User } from "@supabase/supabase-js";
import { beforeEach, expect, test, vi } from "vitest";
import { decideReviewApplication } from "../decide-review-application.server";

const { createClient, hasAuthSessionCookie } = vi.hoisted(() => ({
  createClient: vi.fn(),
  hasAuthSessionCookie: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/src/infrastructure/supabase/server", () => ({ createClient, hasAuthSessionCookie }));

const rpc = vi.fn();
const user = {
  id: "946ac849-7c35-4459-b923-9819862f5d4e",
  aud: "authenticated",
  email: "administrator@example.test",
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: {},
  created_at: "2026-11-22T00:00:00Z",
  email_confirmed_at: "2026-11-22T00:00:00Z",
} satisfies User;
const applicationId = "d891e849-9e5a-455d-886f-8529ce5a06f4";

beforeEach(() => {
  vi.resetAllMocks();
  hasAuthSessionCookie.mockResolvedValue(true);
  createClient.mockResolvedValue({ auth: { getUser: async () => ({ data: { user }, error: null }) }, rpc });
});

test("FR-AUTH-02 returns the recorded decision when another administrator has already reviewed the application", async () => {
  rpc.mockResolvedValueOnce({ data: "admin", error: null, count: null, status: 200, statusText: "OK" });
  rpc.mockResolvedValueOnce({
    data: { status: "rejected", applied: false }, error: null, count: null, status: 200, statusText: "OK",
  });

  await expect(decideReviewApplication({ applicationId, decision: "approved", reason: " Evidence reviewed " }))
    .resolves.toEqual({ status: "decided", applicationId, decision: "rejected", applied: false });
  expect(rpc.mock.calls).toEqual([
    ["sign_in_access_state"],
    ["review_application_decision", {
      application_id: applicationId, decision: "approved", decision_reason: "Evidence reviewed",
    }],
  ]);
});
