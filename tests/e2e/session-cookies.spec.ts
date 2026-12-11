import { randomUUID } from "node:crypto";
import { expect, test, type Page, type Response } from "@playwright/test";
import { combineChunks, createChunks, isChunkLike } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { authCookieName } from "../../src/infrastructure/supabase/session-cookies";
import {
  assertHostedTestConfiguration, createFixtureRunId, createFixtureUser, deleteFixtureUser,
} from "../support/hosted-project";
import { withProviderCondition } from "../support/provider-failure";

test.use({ trace: "off", screenshot: "off", video: "off", ignoreHTTPSErrors: true });

async function ageSession(page: Page, app: URL, name: string, secure = false): Promise<void> {
  const context = page.context();
  const chunks = (await context.cookies(app.origin)).filter((cookie) => isChunkLike(cookie.name, name));
  const value = await combineChunks(name, (chunk) => chunks.find((cookie) => cookie.name === chunk)?.value);
  if (!value?.startsWith("base64-")) throw new Error("Sign-in did not store an SSR session");

  // Age the fixture's stored expiry to trigger Proxy refresh with the original provider tokens.
  const session: unknown = JSON.parse(Buffer.from(value.slice("base64-".length), "base64url").toString());
  if (!session || typeof session !== "object" || !("expires_at" in session)) {
    throw new Error("The fixture session has no expiry");
  }
  const expired = `base64-${Buffer.from(JSON.stringify({ ...session, expires_at: 1 })).toString("base64url")}`;
  await context.clearCookies();
  await context.addCookies(createChunks(name, expired).map((chunk) => ({
    ...chunk, domain: app.hostname, path: "/", secure, httpOnly: true, sameSite: "Lax",
  })));
}

for (const condition of ["expired", "rate limit"] as const) {
  test(`FR-AUTH-06 distinguishes refresh ${condition} from account restriction`, async ({ page, baseURL }) => {
    const app = new URL(baseURL ?? "");
    const { origin, publishableKey } = assertHostedTestConfiguration();
    const sessionName = authCookieName(origin);
    const runId = createFixtureRunId();
    const email = `${runId}-refresh-state@example.com`;
    const password = randomUUID();
    const id = await createFixtureUser(runId, email, password, {
      full_name: "Session Refresh Fixture", requested_role: "student",
    });
    const hasSessionCookie = async () => (await page.context().cookies()).some(({ name }) => isChunkLike(name, sessionName));

    try {
      await page.goto("/sign-in");
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(page.getByText(/Your student application is pending review/)).toBeVisible();
      await ageSession(page, app, sessionName);

      if (condition === "expired") {
        const other = createClient(origin, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
        expect((await other.auth.signInWithPassword({ email, password })).error).toBeNull();
        expect((await other.auth.signOut({ scope: "global" })).error).toBeNull();
        const checked = page.waitForResponse((response) => new URL(response.url()).pathname === "/application-status");
        await page.goto("/application-status");
        await expect(page).toHaveURL(/\/sign-in\?session=expired$/);
        await expect(page.getByText("Your session expired. Sign in again.")).toBeVisible();
        const expirationResponse = await checked;
        const removalHeaders = (await expirationResponse.headerValues("set-cookie")).filter((header) =>
          isChunkLike(header.split("=", 1)[0], sessionName),
        );
        expect(removalHeaders.length, "refresh expiration sent session cookie removals").toBeGreaterThan(0);
        expect(removalHeaders.every((header) =>
          /;\s*(?:max-age=0|expires=Thu, 01 Jan 1970 00:00:00 GMT)(?:;|$)/i.test(header),
        ), "refresh expiration set an expired time for the session cookie").toBe(true);
        await expect.poll(hasSessionCookie).toBe(false);
        await page.setExtraHTTPHeaders({ "x-ecskwela-session-refresh": "expired" });
        await page.goto("/application-status");
        await expect(page).toHaveURL(/\/restricted$/);
      } else {
        await withProviderCondition("auth-refresh-rate-limit", async () => {
          await page.goto("/application-status");
          await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
          expect(await hasSessionCookie()).toBe(true);
          await expect(page.getByText(/Your student application is pending review/)).toHaveCount(0);
        });
        await page.getByRole("button", { name: "Try again" }).click();
        await expect(page.getByText(/Your student application is pending review/)).toBeVisible();
        await page.goto("/sign-in?session=expired");
        expect(await hasSessionCookie()).toBe(true);
        await page.goto("/application-status");
        await expect(page.getByText(/Your student application is pending review/)).toBeVisible();
      }
    } finally {
      await deleteFixtureUser(runId, id);
    }
  });
}

async function expectSessionCookieFlags(response: Response, name: string, secure: boolean): Promise<void> {
  const sessionHeaders = (await response.headerValues("set-cookie"))
    .map((header) => header.toLowerCase().split(/;\s*/))
    .filter(([cookie]) => isChunkLike(cookie.split("=", 1)[0], name));
  expect(sessionHeaders.length, "response wrote session cookies").toBeGreaterThan(0);
  for (const [, ...attributes] of sessionHeaders) {
    expect(attributes.includes("httponly"), "session cookie is HttpOnly").toBe(true);
    expect(attributes.includes("samesite=lax"), "session cookie is SameSite=Lax").toBe(true);
    expect(attributes.includes("secure"), "session cookie Secure flag").toBe(secure);
  }
}

test("FR-AUTH-06 retries an unconfirmed sign-out, clears stale cookies, and keeps the other session", async ({ page }) => {
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const runId = createFixtureRunId();
  const email = `${runId}-sign-out@example.com`;
  const password = randomUUID();
  const userId = await createFixtureUser(runId, email, password, {
    full_name: "Session Cookie Fixture", requested_role: "student",
  });
  const other = createClient(origin, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const sessionName = authCookieName(origin);
  const hasSessionCookie = async () => (await page.context().cookies()).some(({ name }) => isChunkLike(name, sessionName));

  try {
    expect((await other.auth.signInWithPassword({ email, password })).error).toBeNull();
    await page.goto("/sign-in");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/application-status$/);
    await page.goto("/restricted");
    const main = page.getByRole("main");
    await withProviderCondition("sign-out-verification", async () => {
      await main.getByRole("button", { name: "Sign out", exact: true }).click();
      await expect(page.getByRole("alert").filter({ hasText: /^We could not confirm sign-out\. Try again\.$/ })).toBeVisible();
      await expect(page).toHaveURL(/\/restricted$/);
      expect(await hasSessionCookie()).toBe(true);
    });
    await main.getByRole("button", { name: "Retry sign-out" }).click();
    await expect(page).toHaveURL(/\/sign-in$/);
    expect(await hasSessionCookie()).toBe(false);
    expect(await other.rpc("current_auth_session_is_live")).toMatchObject({ data: true, error: null });
  } finally {
    await deleteFixtureUser(runId, userId);
  }
});

for (const secure of [false, true]) {
  test(`NFR-SEC-02 sets session cookie flags on sign-in and refresh (${secure ? "HTTPS" : "loopback HTTP"})`, async ({ page, baseURL }) => {
    const httpsUrl = secure ? process.env.ECSKWELA_TEST_HTTPS_URL : undefined;
    const app = new URL(httpsUrl ?? baseURL ?? "");
    if (httpsUrl && (app.protocol !== "https:" || !["localhost", "127.0.0.1", "[::1]"].includes(app.hostname))) {
      throw new Error("The HTTPS test URL must use a loopback HTTPS origin");
    }
    if (secure && !httpsUrl) await page.setExtraHTTPHeaders({ "x-forwarded-proto": "https" });

    const { origin } = assertHostedTestConfiguration();
    const name = `sb-${new URL(origin).hostname.split(".")[0]}-auth-token`;
    const runId = createFixtureRunId();
    const email = `${runId}-cookie@example.com`;
    const password = randomUUID();
    const id = await createFixtureUser(runId, email, password, {
      full_name: "Session Cookie Fixture", requested_role: "student",
    });

    try {
      await page.goto(new URL("/sign-in", app).href);
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      const signIn = page.waitForResponse((response) =>
        new URL(response.url()).pathname === "/sign-in" && response.request().method() === "POST",
      );
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await expectSessionCookieFlags(await signIn, name, secure);
      await expect(page.getByText(/Your student application is pending review/)).toBeVisible();

      await ageSession(page, app, name, secure);

      const refresh = await page.goto(new URL("/application-status", app).href);
      if (!refresh) throw new Error("No response from the session refresh request");
      await expectSessionCookieFlags(refresh, name, secure);
      await expect(page.getByText(/Your student application is pending review/)).toBeVisible();
    } finally {
      await deleteFixtureUser(runId, id);
    }
  });
}
