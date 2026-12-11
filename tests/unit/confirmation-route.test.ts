import { createHash } from "node:crypto";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import * as confirmation from "../../src/app/auth/confirm/route";
import * as recovery from "../../src/app/auth/recovery/route";

const { createIsolatedAuthClient, beginPasswordRecovery } = vi.hoisted(() => ({
  createIsolatedAuthClient: vi.fn(),
  beginPasswordRecovery: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/src/infrastructure/supabase/server", () => ({ createIsolatedAuthClient }));
vi.mock("@/src/features/accounts/authentication/password/recovery/password-recovery.server", () => ({
  beginPasswordRecovery,
  recoveryCookie: "ecskwela-password-recovery",
  recoveryCookiePath: "/reset-password",
}));

const origin = process.env.APP_ORIGIN || "https://example.test";
const otherOrigin = new URL(origin);
otherOrigin.port = otherOrigin.port === "444" ? "445" : "444";
const token = "a".repeat(56);
const flows = [
  { path: "/auth/confirm", type: "email", invalid: "/confirm-email/invalid", button: "Confirm email", route: confirmation },
  { path: "/auth/recovery", type: "recovery", invalid: "/reset-password/invalid", button: "Continue to reset password", route: recovery },
];

function post(path: string, type: string, requestOrigin: string | null = origin, tokenHash = token): Request {
  const headers = new Headers({ cookie: "sb-fixture-auth-token=existing" });
  if (requestOrigin !== null) headers.set("origin", requestOrigin);
  return new Request(`${origin}${path}`, {
    method: "POST",
    headers,
    body: new URLSearchParams({ type, token_hash: tokenHash }),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("APP_ORIGIN", origin);
});

afterEach(() => vi.unstubAllEnvs());

test.each(flows)("FR-AUTH-01/05 allows only the embedded prompt styles and theme script for $type links", async ({ path, type, route }) => {
  const response = route.GET(new Request(`${origin}${path}?type=${type}&token_hash=${token}`));
  const html = await response.text();
  const styles = [...html.matchAll(/<style>([\s\S]+?)<\/style>/g)];
  expect(styles).toHaveLength(1);
  const scripts = [...html.matchAll(/<script>([\s\S]+?)<\/script>/g)];
  expect(scripts).toHaveLength(1);
  const scriptDigest = createHash("sha256").update(scripts[0][1]).digest("base64");
  const digest = createHash("sha256").update(styles[0][1]).digest("base64");
  expect(response.headers.get("content-security-policy")?.split("; ").sort()).toEqual([
    `script-src 'sha256-${scriptDigest}'`,
    "default-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'", `style-src 'sha256-${digest}'`,
  ].sort());
  expect(html).not.toMatch(/<(?:script\s+src|link|img)\b/i);
});

test.each(flows)("FR-AUTH-01/05 GET displays a private form and HEAD is inert for $type links", async ({ path, type, invalid, button, route }) => {
  const landing = route.GET(new Request(`${origin}${path}?type=${type}&token_hash=${token}`));
  expect(landing.status).toBe(200);
  expect(landing.headers.get("cache-control")).toBe("no-store");
  expect(landing.headers.get("referrer-policy")).toBe("strict-origin");
  expect(landing.headers.get("set-cookie")).toBeNull();
  expect(await landing.text()).toContain(`<button type="submit">${button}</button>`);

  const malformed = route.GET(new Request(`${origin}${path}?type=${type}&token_hash=${token}%0A`));
  expect(malformed.headers.get("location")).toBe(invalid);
  expect(route.HEAD().status).toBe(405);
  expect(route.HEAD().headers.get("cache-control")).toBe("no-store");
  expect(createIsolatedAuthClient).not.toHaveBeenCalled();
  expect(beginPasswordRecovery).not.toHaveBeenCalled();
});

test.each(flows)("FR-AUTH-01/05 refuses invalid POST origins and fields for $type links", async ({ path, type, invalid, route }) => {
  const duplicate = new URLSearchParams({ type, token_hash: token });
  duplicate.append("token_hash", token);
  for (const request of [
    post(path, type, null),
    post(path, type, "null"),
    post(path, type, otherOrigin.origin),
    post(path, type, `http://${new URL(origin).host}`),
    post(path, "magiclink"),
    post(path, type, origin, "a".repeat(512)),
    new Request(`${origin}${path}`, { method: "POST", headers: { origin }, body: duplicate }),
    new Request(`${origin}${path}?type=${type}&token_hash=${token}`, { method: "POST", headers: { origin }, body: "" }),
  ]) {
    const response = await route.POST(request);
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(invalid);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response.headers.get("set-cookie")).toBeNull();
  }
  expect(createIsolatedAuthClient).not.toHaveBeenCalled();
  expect(beginPasswordRecovery).not.toHaveBeenCalled();
});

test("FR-AUTH-01 accepts one overlapping signup verification and revokes only its isolated session", async () => {
  const authorized = { data: { session: {}, user: { email_confirmed_at: "2026-11-19" } }, error: null };
  const provider = Promise.withResolvers<typeof authorized>();
  const exchangeStarted = Promise.withResolvers<void>();
  const verifyOtp = vi.fn().mockImplementationOnce(() => {
    exchangeStarted.resolve();
    return provider.promise;
  });
  const signOut = vi.fn().mockResolvedValue({ error: null });
  createIsolatedAuthClient.mockReturnValue({ auth: { verifyOtp, signOut } });

  const first = confirmation.POST(post("/auth/confirm", "email"));
  await exchangeStarted.promise;
  try {
    expect((await confirmation.POST(post("/auth/confirm", "signup"))).headers.get("location")).toBe("/confirm-email/invalid");
    expect(verifyOtp).toHaveBeenCalledExactlyOnceWith({ type: "signup", token_hash: token });
    expect(signOut).not.toHaveBeenCalled();
  } finally {
    provider.resolve(authorized);
  }
  const response = await first;
  expect(response.headers.get("location")).toBe("/confirm-email/verified");
  expect(response.headers.get("set-cookie")).toBeNull();
  expect(signOut).toHaveBeenCalledExactlyOnceWith({ scope: "local" });
});

test("FR-AUTH-05 POST stores only an opaque, path-scoped recovery handle", async () => {
  beginPasswordRecovery.mockResolvedValue({ handle: "isolated-handle", maxAge: 600 });
  const response = await recovery.POST(post("/auth/recovery", "recovery"));
  expect(beginPasswordRecovery).toHaveBeenCalledExactlyOnceWith(token);
  expect(response.headers.get("location")).toBe("/reset-password");
  expect(response.headers.get("set-cookie")).toMatch(/^ecskwela-password-recovery=isolated-handle; Path=\/reset-password;.*Secure; HttpOnly; SameSite=lax$/);
  expect(response.headers.get("set-cookie")).not.toContain(token);
});

test("FR-AUTH-01/05 uses the loopback request host and ignores forwarded origin headers", async () => {
  vi.stubEnv("APP_ORIGIN", undefined);
  const localOrigin = "http://127.0.0.1:3100";
  const request = (requestOrigin: string) => new Request("http://localhost:3100/auth/recovery", {
    method: "POST",
    headers: { host: "127.0.0.1:3100", origin: requestOrigin, "x-forwarded-host": "example.test" },
    body: new URLSearchParams({ type: "recovery", token_hash: token }),
  });
  beginPasswordRecovery.mockResolvedValue({ handle: "isolated-handle", maxAge: 600 });

  expect((await recovery.POST(request("http://example.test"))).headers.get("location")).toBe("/reset-password/invalid");
  const response = await recovery.POST(request(localOrigin));
  expect(response.headers.get("location")).toBe("/reset-password");
  expect(response.headers.get("set-cookie")).not.toContain("Secure");
  expect(beginPasswordRecovery).toHaveBeenCalledTimes(1);
});

test("FR-AUTH-05 accepts configured HTTP origins only for loopback", async () => {
  const request = (origin: string) => new Request(`${origin}/auth/recovery`, {
    method: "POST",
    headers: { origin },
    body: new URLSearchParams({ type: "recovery", token_hash: token }),
  });
  vi.stubEnv("APP_ORIGIN", "http://example.test");
  expect((await recovery.POST(request("http://example.test"))).headers.get("location")).toBe("/reset-password/invalid");
  expect(beginPasswordRecovery).not.toHaveBeenCalled();

  vi.stubEnv("APP_ORIGIN", "http://localhost:3000");
  beginPasswordRecovery.mockResolvedValue({ handle: "isolated-handle", maxAge: 600 });
  expect((await recovery.POST(request("http://localhost:3000"))).headers.get("location")).toBe("/reset-password");
});
