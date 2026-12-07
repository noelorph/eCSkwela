import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import {
  assertHostedTestConfiguration,
  createFixtureRecoveryToken,
  createFixtureRunId,
  createFixtureUser,
  deleteFixtureUser,
} from "../support/hosted-project";
import { expectAccessiblePage, expectControlAtDoubleZoom } from "../support/accessibility";
import { withProviderCondition } from "../support/provider-failure";

test.use({ trace: "off", screenshot: "off", video: "off" });

test("FR-AUTH-05 accepts a provider recovery link once without granting app access", async ({ page }) => {
  test.setTimeout(60_000);
  const runId = createFixtureRunId();
  const email = `${runId}-recovery@example.com`;
  const oldPassword = randomUUID();
  const newPassword = randomUUID();
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const client = createClient(origin, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const userId = await createFixtureUser(runId, email, oldPassword, {
    full_name: "Fixture Applicant",
    requested_role: "student",
  });

  try {
    await page.goto("/reset-password");
    await expect(page).toHaveURL(/\/reset-password\/invalid$/);
    const invalidHash = randomUUID().replaceAll("-", "").padEnd(56, "0");
    await page.goto(`/auth/recovery?type=recovery&token_hash=${invalidHash}`);
    const continueToReset = page.getByRole("button", { name: "Continue to reset password", exact: true });
    await continueToReset.click();
    await expect(page).toHaveURL(/\/reset-password\/invalid$/);
    await expect(page.getByLabel("New password")).toHaveCount(0);

    const token = await createFixtureRecoveryToken(runId, email);
    const href = `/auth/recovery?type=recovery&token_hash=${encodeURIComponent(token)}`;
    await page.goto(href).catch(() => { throw new Error("Could not open the fixture recovery route"); });
    await expect(page.getByRole("heading", { name: "Reset your password" })).toBeVisible();
    expect((await page.context().cookies()).some(({ name }) => name === "ecskwela-password-recovery")).toBe(false);
    await continueToReset.click();
    await expect.poll(() => new URL(page.url()).pathname).toBe("/reset-password");
    expect((await page.context().cookies()).some(({ name }) => /^sb-.*-auth-token/.test(name))).toBe(false);
    await withProviderCondition("recovery-read", async () => {
      await page.reload();
      await expect(page.getByRole("main").getByRole("alert"))
        .toHaveText("We could not check your reset link. Try again.");
      await expect(page).toHaveURL(/\/reset-password$/);
      expect((await page.context().cookies()).some(({ name }) => name === "ecskwela-password-recovery")).toBe(true);
    });
    await page.getByRole("button", { name: "Try again", exact: true }).click();
    await page.setViewportSize({ width: 320, height: 700 });
    await expect(page.getByLabel("New password")).toHaveValue("");
    await expect(page.getByLabel("Confirm password")).toHaveValue("");
    await expectControlAtDoubleZoom(page, page.getByRole("button", { name: "Update password" }));
    await expectAccessiblePage(page);
    await page.getByLabel("New password").fill(newPassword);
    await page.getByLabel("Confirm password").fill(oldPassword);
    await page.getByRole("button", { name: "Update password" }).click();
    const validationMessage = "Enter matching passwords. Use at least 15 characters and at most 72 UTF-8 bytes.";
    await expect(page.getByRole("main").getByRole("alert"))
      .toHaveText(validationMessage);
    await expect(page.getByLabel("New password"))
      .toHaveAccessibleDescription(validationMessage);
    await expect(page.getByLabel("Confirm password"))
      .toHaveAccessibleDescription(validationMessage);
    await expect(page.getByLabel("New password")).toHaveValue("");
    await expect(page.getByLabel("Confirm password")).toHaveValue("");
    await withProviderCondition("recovery-read", async () => {
      await page.getByLabel("New password").fill(newPassword);
      await page.getByLabel("Confirm password").fill(newPassword);
      await page.getByRole("button", { name: "Update password" }).click();
      await expect(page.getByRole("alert").filter({ hasText: /^We could not check your reset link\. Try again\.$/ })).toBeVisible();
      await expect(page.getByLabel("New password")).toHaveAttribute("aria-invalid", "false");
      expect((await page.context().cookies()).some(({ name }) => name === "ecskwela-password-recovery")).toBe(true);
    });
    await page.getByLabel("New password").fill(newPassword);
    await page.getByLabel("Confirm password").fill(newPassword);
    await page.getByRole("button", { name: "Update password" }).click();
    await expect(page).toHaveURL(/\/sign-in(?:\?password=changed)?$/);
    await expect(page.getByRole("status").filter({ hasText: "Password updated" })).toBeVisible();

    await page.goto(href).catch(() => { throw new Error("Could not open the consumed fixture recovery route"); });
    await continueToReset.click();
    await expect.poll(() => new URL(page.url()).pathname).toBe("/reset-password/invalid");
    await expect(page.getByLabel("New password")).toHaveCount(0);

    const oldLogin = await client.auth.signInWithPassword({ email, password: oldPassword });
    expect(oldLogin.error?.code).toBe("invalid_credentials");
    const login = await client.auth.signInWithPassword({ email, password: newPassword });
    expect(login.error).toBeNull();
    const access = await client.rpc("sign_in_access_state");
    expect(access.error).toBeNull();
    expect(access.data).toBe("pending");
  } finally {
    await deleteFixtureUser(runId, userId);
  }
});
