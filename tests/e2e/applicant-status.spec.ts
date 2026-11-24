import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { expectAccessiblePage, expectControlAtDoubleZoom } from "../support/accessibility";
import { createFixtureRunId, createFixtureUser, deleteFixtureUser } from "../support/hosted-project";
import { submitAndCheckPending } from "../support/pending-request";
import { withProviderCondition } from "../support/provider-failure";

test.use({ trace: "off", screenshot: "off", video: "off" });

test("E04 keeps the pending application and its actions readable during refresh", async ({ page }) => {
  const run = createFixtureRunId();
  const email = `${run}-applicant@example.com`;
  const password = randomUUID();
  const id = await createFixtureUser(run, email, password, {
    full_name: "Pending applicant",
    requested_role: "professor",
  });
  try {
    await page.setViewportSize({ width: 320, height: 760 });
    await page.goto("/sign-in");
    await page.getByLabel("Email address", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/application-status$/);

    const main = page.getByRole("main");
    await expect(main.getByRole("definition").filter({ hasText: /^Professor$/ })).toBeVisible();
    const pending = main.getByRole("definition").filter({ hasText: /^Pending review$/ });
    await expect(pending).toBeVisible();
    const refresh = main.getByRole("button", { name: "Refresh status" });
    await expectAccessiblePage(page);
    await expectControlAtDoubleZoom(page, refresh);
    await submitAndCheckPending(page, refresh, "Refreshing status…", async () => {
      await expect(pending).toBeVisible();
    });
    await expect(pending).toBeVisible();
    await expect(refresh).toBeEnabled();
    await expect(main.getByRole("button", { name: "Sign out", exact: true })).toBeVisible();

    await withProviderCondition("auth-user", async () => {
      await page.reload();
      await expect(main.getByRole("alert")).toHaveText("Application status could not be loaded.");
      await expect(pending).toHaveCount(0);
      await expect(page).toHaveURL(/\/application-status$/);
    });
    await main.getByRole("button", { name: "Try again", exact: true }).click();
    await expect(pending).toBeVisible();

    await page.goto("/settings/profile");
    await expect(main.getByText("Sign in with an approved account to view your profile.")).toBeVisible();
    await expect(main.getByRole("button", { name: "Save changes", exact: true })).toHaveCount(0);

    await page.goto("/admin/applications");
    await expect(page).toHaveURL(/\/restricted$/);
    await expect(main.getByRole("link", { name: "Open application" })).toHaveCount(0);
  } finally {
    await deleteFixtureUser(run, id);
  }
});
