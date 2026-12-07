import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { expectAccessiblePage } from "../support/accessibility";
import { authenticatorCode } from "../support/authenticator-code";
import {
  createFixtureRunId,
  createFixtureUser,
  deleteFixtureUser,
  provisionFixtureAdministrator,
} from "../support/hosted-project";

test.use({ trace: "off", screenshot: "off", video: "off" });

test("FR-AUTH-03 requires the owner-enrolled authenticator before opening the admin home", async ({ page }) => {
  test.setTimeout(90_000);
  const runId = createFixtureRunId();
  const email = `${runId}-mfa@example.com`;
  const password = randomUUID();
  const userId = await createFixtureUser(runId, email, password);
  let applicantId: string | undefined;

  try {
    applicantId = await createFixtureUser(runId, `${runId}-applicant@example.com`, password, {
      full_name: `${runId} Applicant`,
      requested_role: "professor",
    });
    const { secret } = await provisionFixtureAdministrator(runId, userId, email, password);
    await page.goto("/sign-in");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/mfa\/challenge$/);
    await page.getByLabel("Authenticator code").fill(authenticatorCode(secret));
    await page.getByRole("button", { name: "Verify code" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { name: "Administrator home" })).toBeVisible();
    await page.setViewportSize({ width: 375, height: 800 });
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("link", { name: "Profile settings" }).click();
    await expect(page).toHaveURL(/\/admin\/settings\/profile$/);
    await expect(page.getByRole("definition").filter({ hasText: /^admin$/ })).toBeVisible();
    const changePassword = page.getByRole("button", { name: "Change password" });
    await changePassword.click();
    await expect(page.getByRole("dialog", { name: "Change password" }).getByLabel("Current password")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(changePassword).toBeFocused();
    await page.goto("/admin");
    await page.getByRole("link", { name: "Review applications" }).click();
    const openApplication = page.getByRole("link", { name: `Open application for ${runId} Applicant` });
    await expect(openApplication).toBeVisible();
    expect(await page.locator("body").evaluate((body) => body.scrollWidth <= innerWidth)).toBe(true);
    await expectAccessiblePage(page);
    await openApplication.click();
    const reject = page.getByRole("button", { name: "Reject application" });
    await reject.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expectAccessiblePage(page);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(reject).toBeFocused();
    await page.keyboard.press("Enter");
    await dialog.getByLabel("Review reason").fill("Fixture rejection");
    await dialog.getByRole("button", { name: "Reject application" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Application rejected." })).toBeVisible();
    await expect(openApplication).toHaveCount(0);

    await page.context().clearCookies();
    await page.goto("/sign-in");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/mfa\/challenge$/, { timeout: 20_000 });
    await expect(page.getByRole("button", { name: "Set up an authenticator" })).toHaveCount(0);
    const recoveryHelp = page.getByText("Lost your authenticator?", { exact: true });
    const recoveryStatus = page.getByText(/Owner-assisted factor reset is currently unavailable/);
    await expect(recoveryStatus).toBeHidden();
    await recoveryHelp.focus();
    await expect(recoveryHelp).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(recoveryStatus).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(recoveryStatus).toBeHidden();
    await page.getByLabel("Authenticator code").fill(authenticatorCode(secret));
    await page.getByRole("button", { name: "Verify code" }).click();
    await expect(page).toHaveURL(/\/admin$/);

  } finally {
    const fixtureIds = applicantId ? [userId, applicantId] : [userId];
    const cleanup = await Promise.allSettled(fixtureIds.map((id) => deleteFixtureUser(runId, id)));
    if (cleanup.some((result) => result.status === "rejected")) throw new Error("Review fixture cleanup failed");
  }
});
