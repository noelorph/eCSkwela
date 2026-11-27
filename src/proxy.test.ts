import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { proxy } from "./proxy";

const sessionName = "sb-fixture-auth-token";
const refreshHeader = "x-middleware-request-x-ecskwela-session-refresh";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://fixture.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "fixture-key");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function readAgedSession(status: number, errorCode: string) {
  vi.stubGlobal("fetch", async () => Response.json({ error_code: errorCode }, { status }));
  const session = { access_token: "fixture", refresh_token: "fixture", expires_at: 1 };
  const cookie = `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
  return proxy(new NextRequest("http://localhost/application-status", {
    headers: { cookie: `${sessionName}=${cookie}`, host: "localhost", "x-forwarded-proto": "http" },
  }));
}

test("NFR-SEC-02 Proxy reports missing browser credentials before deriving the session cookie", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", undefined);

  await expect(proxy(new NextRequest("http://localhost/application-status")))
    .rejects.toThrow("Supabase browser credentials are missing.");
});

test("FR-AUTH-06 Proxy expires a terminal refresh cookie and forwards a request-only expiry signal", async () => {
  const response = await readAgedSession(400, "refresh_token_not_found");
  expect(response.headers.get(refreshHeader)).toBe("expired");
  expect(response.headers.get("x-ecskwela-session-refresh")).toBeNull();
  expect(response.cookies.get(sessionName)).toMatchObject({
    name: sessionName, value: "", maxAge: 0, expires: new Date(0), path: "/", secure: false,
  });
});

test("FR-AUTH-06 Proxy keeps an aged session when the Auth SDK tries to clear it on a rate limit", async () => {
  const response = await readAgedSession(429, "over_request_rate_limit");
  expect(response.headers.get(refreshHeader)).toBe("unavailable");
  expect(response.cookies.has(sessionName)).toBe(false);
  expect(response.headers.get("x-middleware-request-cookie")).toContain(`${sessionName}=base64-`);
});
