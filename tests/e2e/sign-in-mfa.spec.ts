import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { authenticatorCode } from "../support/authenticator-code";
import { provisionFixtureAdministrator, createFixtureRunId, createFixtureUser, deleteFixtureUser } from "../support/hosted-project";

test.use({ trace: "off", screenshot: "off", video: "off" });

test("FR-AUTH-04 offers only the owner-enrolled factor on the administrator challenge", async ({ page }) => {
  test.setTimeout(90_000);
  const runId = createFixtureRunId();
  const email = `${runId}-totp@example.com`;
  const password = randomUUID();
  const userId = await createFixtureUser(runId, email, password);
  try {
    await page.goto("/mfa/setup");
    await expect(page).toHaveURL(/\/restricted$/);
    const { factorId, secret } = await provisionFixtureAdministrator(runId, userId, email, password);
    await page.goto("/sign-in");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/mfa\/challenge$/);
    await page.goto("/mfa/setup");
    await expect(page).toHaveURL(/\/mfa\/challenge$/);
    await expect(page.getByRole("button", { name: "Set up an authenticator" })).toHaveCount(0);
    await expect(page.locator("main code")).toHaveCount(0);
    await expect(page.locator('input[name="factor_id"]')).toHaveValue(factorId);
    await page.getByLabel("Authenticator code").fill(authenticatorCode(secret));
    await page.getByRole("button", { name: "Verify code" }).click();
    await expect(page).toHaveURL(/\/admin$/);
  } finally {
    await deleteFixtureUser(runId, userId);
  }
});
