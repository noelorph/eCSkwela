import type { User } from "@supabase/supabase-js";
import { beforeEach, expect, test, vi } from "vitest";
import { readApplicationStatus } from "../read-application-status.server";

const { createClient, hasAuthSessionCookie } = vi.hoisted(() => ({
  createClient: vi.fn(),
  hasAuthSessionCookie: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/src/infrastructure/supabase/server", () => ({ createClient, hasAuthSessionCookie }));

const rpc = vi.fn();
const maybeSingle = vi.fn();
const user = {
  id: "946ac849-7c35-4459-b923-9819862f5d4e",
  aud: "authenticated",
  email: "applicant@example.test",
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: {},
  created_at: "2026-11-22T00:00:00Z",
  email_confirmed_at: "2026-11-22T00:00:00Z",
} satisfies User;

beforeEach(() => {
  vi.resetAllMocks();
  hasAuthSessionCookie.mockResolvedValue(true);
  createClient.mockResolvedValue({ auth: { getUser: async () => ({ data: { user }, error: null }) }, rpc });
});

test.each([
  [false, { status: "sign-in-required", reason: "unavailable" }],
  [true, { status: "denied" }],
] as const)("FR-AUTH-02 checks session liveness (%s) when no application row is visible", async (live, expected) => {
  rpc.mockReturnValueOnce({ maybeSingle }).mockResolvedValueOnce({
    data: live, error: null, count: null, status: 200, statusText: "OK",
  });
  maybeSingle.mockResolvedValue({ data: null, error: null, count: null, status: 200, statusText: "OK" });

  await expect(readApplicationStatus()).resolves.toEqual(expected);
  expect(rpc.mock.calls).toEqual([["current_application_status"], ["current_auth_session_is_live"]]);
});
