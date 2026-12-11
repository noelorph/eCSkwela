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
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  const roles = page.getByRole("group", { name: "Requested role" });
  await expect(roles.getByRole("radio")).toHaveCount(2);
  await expect(roles.getByRole("radio", { name: "Student", exact: true })).not.toBeChecked();
  const professor = roles.getByRole("radio", { name: "Professor", exact: true });
  await professor.check();
  await expect(professor).toBeChecked();
});

test("FR-AUTH-01 clears the registration password after returning from sign-in", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Password", { exact: true }).fill(randomUUID());
  await page.getByRole("link", { name: "Back to sign in" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByRole("main").getByLabel("Password", { exact: true })).toHaveValue("");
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

test("FR-AUTH-01 preserves a pasted name and explains a name that exceeds the limit", async ({ page }) => {
  await page.goto("/register");
  const name = page.getByLabel("Full name");
  const boundaryName = "É".repeat(198) + "𐀀";
  const paddedName = ` ${boundaryName} `;
  await name.focus();
  await page.keyboard.insertText(paddedName);
  await expect(name).toHaveValue(paddedName);
  await name.evaluate((input: HTMLInputElement) => {
    const end = input.value.length;
    input.setSelectionRange(end, end);
  });
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.insertText("A");
  await expect(name).toHaveValue(` ${boundaryName}A `);
  await page.getByLabel("Email address", { exact: true }).fill(`invalid-${randomUUID()}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill(randomUUID());
  await page.getByRole("radio", { name: "Student", exact: true }).check();
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(name).toHaveAccessibleDescription("Enter a name with 200 characters or fewer.");
});

test.use({ trace: "off", screenshot: "off", video: "off" });

test("FR-AUTH-01 returns equivalent resend feedback and cookies across account states", async ({ page }) => {
  const run = createFixtureRunId();
  const password = randomUUID();
  const confirmed = `${run}-confirmed@example.com`;
  const unconfirmed = `${run}-unconfirmed@example.com`;
  const unknown = `${run}-unknown@example.com`;
  const fixtureIds: string[] = [];

  try {
    fixtureIds.push(await createFixtureUser(run, confirmed, password));
    // Generating a signup link starts the provider cooldown without sending mail.
    fixtureIds.push((await createFixtureConfirmation(run, unconfirmed, password)).userId);

    for (const [state, email] of [["unknown", unknown], ["confirmed", confirmed], ["unconfirmed", unconfirmed]]) {
      await test.step(state, async () => {
        await page.context().clearCookies();
        await page.goto("/confirm-email");
        const main = page.getByRole("main");
        await main.getByLabel("Email address", { exact: true }).fill(email);
        const resend = main.getByRole("button", { name: "Resend confirmation email", exact: true });
        const submitted = page.waitForResponse((response) =>
          new URL(response.url()).pathname === "/confirm-email" && response.request().method() === "POST",
        );
        await resend.click();
        const response = await submitted;
        expect(response.status()).toBe(200);
        const message = "Check your inbox and spam folder for a confirmation email. If it does not arrive, try again when resend is available.";
        await expect(page.getByRole("status").filter({ hasText: message })).toHaveText(message);
        await expect(main.getByText(/^Available in (?:[1-9]|[1-5]\d|60) seconds?\.$/)).toBeVisible();
        await expect(resend).toBeDisabled();
        const cookies = await response.headerValues("set-cookie");
        expect.soft(cookies.length, "response writes only the browser cooldown cookie").toBe(1);
        const cooldown = cookies.find((header) => header.startsWith("ecskwela-confirmation-resend="));
        expect(cooldown?.toLowerCase().split(/;\s*/).slice(1)).toEqual(expect.arrayContaining([
          "path=/confirm-email", "max-age=60", "httponly", "samesite=lax",
        ]));
      });
    }
  } finally {
    await Promise.all(fixtureIds.map((id) => deleteFixtureUser(run, id)));
  }
});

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
