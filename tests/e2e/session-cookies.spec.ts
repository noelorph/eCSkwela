import { randomUUID } from "node:crypto";
import { expect, test, type Response } from "@playwright/test";
import { combineChunks, createChunks, isChunkLike } from "@supabase/ssr";
import {
  assertHostedTestConfiguration, createFixtureRunId, createFixtureUser, deleteFixtureUser,
} from "../support/hosted-project";

test.use({ trace: "off", screenshot: "off", video: "off", ignoreHTTPSErrors: true });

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

      const refresh = await page.goto(new URL("/application-status", app).href);
      if (!refresh) throw new Error("No response from the session refresh request");
      await expectSessionCookieFlags(refresh, name, secure);
      await expect(page.getByText(/Your student application is pending review/)).toBeVisible();
    } finally {
      await deleteFixtureUser(runId, id);
    }
  });
}
