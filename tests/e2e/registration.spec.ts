import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import {
  assertHostedTestConfiguration,
  createFixtureConfirmation,
  createFixtureRunId,
  createFixtureUser,
  deleteFixtureUser,
} from "../support/hosted-project";
import { expect, test } from "@playwright/test";

test("FR-AUTH-01 exposes only student and professor application roles", async ({ page }) => {
  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "Register" })).toBeVisible();
  const roles = page.getByRole("group", { name: "Requested role" });
  await expect(roles.getByRole("radio")).toHaveCount(2);
  await expect(roles.getByRole("radio", { name: "Student", exact: true })).not.toBeChecked();
  const professor = roles.getByRole("radio", { name: "Professor", exact: true });
  await professor.check();
  await expect(professor).toBeChecked();
});

test("FR-AUTH-01 routes malformed confirmation to the local recovery screen", async ({ page }) => {
  await page.goto("/auth/confirm?type=recovery&next=https%3A%2F%2Fexample.com");
  await expect(page).toHaveURL(/\/confirm-email\/invalid$/);
  await expect(page.getByRole("heading", { name: "Confirmation link unavailable" })).toBeVisible();
});

test("FR-AUTH-01 retains non-secret fields when server validation rejects registration", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Full name").fill("   ");
  const email = `invalid-${randomUUID()}@example.com`;
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(randomUUID());
  await page.getByRole("radio", { name: "Student", exact: true }).check();
  await page.getByRole("button", { name: "Create account", exact: true }).click();

  await expect(page.getByRole("main").getByRole("alert"))
    .toHaveText("Check your name, email, password, and requested role.");
  await expect(page.getByLabel("Email address", { exact: true })).toHaveValue(email);
  await expect(page.getByRole("radio", { name: "Student", exact: true })).toBeChecked();
  await expect(page.getByLabel("Password", { exact: true })).toHaveValue("");
});

test.use({ trace: "off", screenshot: "off", video: "off" });

test.describe("provider-generated confirmation link", () => {
  test("FR-AUTH-01 confirms a link on explicit submission and preserves the existing browser sign-in", async ({ page, browser, baseURL }) => {
    const run = createFixtureRunId();
    const email = `${run}-confirmation@example.com`;
    const password = randomUUID();
    const { userId, token } = await createFixtureConfirmation(run, email, password);
    const fixtureIds = [userId];
    const other = await browser.newContext({ baseURL });
    try {
      const signedIn = await other.newPage();
      const existingEmail = `${run}-existing@example.com`;
      fixtureIds.push(await createFixtureUser(run, existingEmail, password, {
        full_name: "Existing Applicant", requested_role: "student",
      }));
      await signedIn.goto("/sign-in");
      await signedIn.getByLabel("Email address", { exact: true }).fill(existingEmail);
      await signedIn.getByLabel("Password", { exact: true }).fill(password);
      await signedIn.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(signedIn).toHaveURL(/\/application-status$/);

      const authCookies = async (context: typeof other) => (await context.cookies())
        .filter(({ name }) => /^sb-.*-auth-token/.test(name));
      const existingCookies = await authCookies(other);
      expect(existingCookies.length).toBeGreaterThan(0);
      const href = `/auth/confirm?type=email&token_hash=${encodeURIComponent(token)}`;
      const tabs = [page, signedIn];
      await Promise.all(tabs.map((tab) => tab.goto(href).catch(() => {
        throw new Error("Could not open the fixture confirmation route");
      })));
      await expect(page.getByRole("button", { name: "Confirm email", exact: true })).toBeVisible();
      await signedIn.getByRole("button", { name: "Confirm email", exact: true }).click();
      await expect.poll(() => new URL(signedIn.url()).pathname).toBe("/confirm-email/verified");
      expect((await authCookies(page.context())).length).toBe(0);
      const preservedCookies = await authCookies(other);
      expect(JSON.stringify(preservedCookies) === JSON.stringify(existingCookies)).toBe(true);
      await expect(signedIn.getByRole("heading", { name: "Email confirmed" })).toBeVisible();
      await expect(signedIn.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in");

      const { origin, publishableKey } = assertHostedTestConfiguration();
      const client = createClient(origin, publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const signIn = await client.auth.signInWithPassword({ email, password });
      expect(signIn.error).toBeNull();

      const profile = await client.from("profiles").select("id").eq("id", userId);
      expect(profile.error).toBeNull();
      expect(profile.data).toEqual([]);
      const application = await client.from("account_applications").select("status, requested_role")
        .eq("profile_id", userId).single();
      expect(application.error).toBeNull();
      expect(application.data).toEqual({ status: "pending", requested_role: "professor" });
      const role = await client.rpc("current_access_role");
      expect(role.error).toBeNull();
      expect(role.data).toBeNull();
    } finally {
      await Promise.all([other.close(), ...fixtureIds.map((id) => deleteFixtureUser(run, id))]);
    }
  });
});
