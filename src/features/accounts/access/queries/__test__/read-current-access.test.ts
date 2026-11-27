import { AuthApiError, AuthRetryableFetchError, AuthSessionMissingError } from "@supabase/supabase-js";
import { beforeEach, expect, test, vi } from "vitest";
import { API_PATHS } from "@/src/config/api-paths";
import { GET } from "@/src/app/api/authoring/jobs/[jobId]/route";
import { readCurrentAccess, requireCurrentAccess } from "../read-current-access.server";

const { createClient, hasAuthSessionCookie } = vi.hoisted(() => ({
  createClient: vi.fn(),
  hasAuthSessionCookie: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/src/infrastructure/supabase/server", () => ({ createClient, hasAuthSessionCookie }));

const getUser = vi.fn();
const rpc = vi.fn();
const user = { id: crypto.randomUUID(), email_confirmed_at: "2026-11-22T00:00:00Z" };
const jobId = crypto.randomUUID();

beforeEach(() => {
  vi.resetAllMocks();
  getUser.mockResolvedValue({ data: { user }, error: null });
  createClient.mockResolvedValue({ auth: { getUser }, rpc });
  hasAuthSessionCookie.mockResolvedValue(false);
});

function readStatus() {
  return GET(new Request(`http://localhost${API_PATHS.AUTHORING.JOB(jobId)}`), {
    params: Promise.resolve({ jobId }),
  });
}

async function expectStatusError(status: 401 | 503, code: "AUTHENTICATION_REQUIRED" | "UNAVAILABLE") {
  const response = await readStatus();
  expect(response.status).toBe(status);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(await response.json()).toEqual({
    status: "error",
    code,
    message: expect.stringMatching(status === 503 ? /could not be confirmed/ : /Sign in/),
    request_id: expect.any(String),
  });
}

test.each([
  new AuthRetryableFetchError("raw transport error", 0),
  new AuthApiError("raw Auth rate limit", 429, "over_request_rate_limit"),
])("NFR-SEC-01 an Auth outage returns retryable job status and denies access", async (error) => {
  getUser.mockResolvedValue({ data: { user: null }, error });

  await expectStatusError(503, "UNAVAILABLE");
  await expect(requireCurrentAccess()).resolves.toBeNull();
  expect(rpc).not.toHaveBeenCalled();
});

test.each([0, 429, 503])("NFR-SEC-01 a current-access RPC outage returns retryable job status (%i)", async (status) => {
  rpc.mockResolvedValue({ data: null, error: { message: "raw access error" }, status });

  await expectStatusError(503, "UNAVAILABLE");
  expect(rpc.mock.calls).toEqual([["sign_in_access_state"]]);
});

test.each([
  { error: new AuthSessionMissingError(), hasCookie: false, reason: { status: "denied" } },
  { error: new AuthSessionMissingError(), hasCookie: true, reason: { status: "sign-in-required", reason: "expired" } },
  {
    error: new AuthApiError("session expired", 403, "session_expired"),
    hasCookie: true,
    reason: { status: "sign-in-required", reason: "expired" },
  },
])("NFR-SEC-01 a missing or expired session still requires sign-in (%#)", async ({ error, hasCookie, reason }) => {
  getUser.mockResolvedValue({ data: { user: null }, error });
  hasAuthSessionCookie.mockResolvedValue(hasCookie);

  await expectStatusError(401, "AUTHENTICATION_REQUIRED");
  await expect(readCurrentAccess()).resolves.toEqual(reason);
  expect(rpc).not.toHaveBeenCalled();
});

test("NFR-SEC-01 a verified Auth identity with a revoked database session still requires sign-in", async () => {
  rpc.mockResolvedValue({ data: null, error: null, status: 200 });

  await expectStatusError(401, "AUTHENTICATION_REQUIRED");
  await expect(readCurrentAccess()).resolves.toEqual({ status: "sign-in-required", reason: "unavailable" });
});
