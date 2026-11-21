import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { submitAndCheckPending } from "../support/pending-request";
import { withProviderCondition } from "../support/provider-failure";
import { authenticatorCode } from "../support/authenticator-code";
import { provisionFixtureAdministrator, createFixtureRunId, createFixtureUser, deleteFixtureUser } from "../support/hosted-project";

test.use({ trace: "off", screenshot: "off", video: "off" });

test("FR-AUTH-02 keeps a stale review tab read-only after another tab commits", async ({ page, context }) => {
  test.setTimeout(90_000);
  page.setDefaultTimeout(12_000);
  const runId = createFixtureRunId();
  const email = `${runId}-review-admin@example.com`;
  const password = randomUUID();
  const reviewerId = await createFixtureUser(runId, email, password);
  let applicantId: string | undefined;
  const other = await context.newPage();
  other.setDefaultTimeout(12_000);

  try {
    applicantId = await createFixtureUser(runId, `${runId}-review-applicant@example.com`, password, {
      full_name: runId, requested_role: "student",
    });
    const { secret } = await provisionFixtureAdministrator(runId, reviewerId, email, password);
    await page.goto("/sign-in");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.getByLabel("Authenticator code").fill(authenticatorCode(secret));
    await page.getByRole("button", { name: "Verify code" }).click();
    await expect(page).toHaveURL(/\/admin$/);

    await page.goto("/admin/applications?decision=approved");
    await expect(page.getByText("Application approved.", { exact: true })).toHaveCount(0);
    await page.getByRole("link", { name: `Open application for ${runId}`, exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/applications\/[0-9a-f-]+$/);
    const detail = new URL(page.url()).pathname;
    const approve = page.getByRole("button", { name: "Approve application", exact: true });
    // Finish the first tab's streamed read before arming the server-wide failure for the second tab.
    await expect(approve).toBeVisible();
    if (process.env.ECSKWELA_TEST_FAILURE_DIR) {
      await withProviderCondition("review-queue", async () => {
        await other.goto(detail);
        await expect(other.getByRole("main").getByRole("alert")).toHaveText("Application details could not be loaded.");
        await expect(other.getByRole("button", { name: "Reject application", exact: true })).toHaveCount(0);
      });
      await expect(other.getByRole("heading", { name: "Review application", level: 1 })).toBeFocused();
      await other.getByRole("button", { name: "Try again", exact: true }).click();
    } else {
      await other.goto(detail);
    }
    const reject = other.getByRole("button", { name: "Reject application", exact: true });
    await reject.click();
    const staleDialog = other.getByRole("dialog");
    await staleDialog.getByLabel("Review reason").fill("Stale browser review.");

    await approve.click();
    const approveDialog = page.getByRole("dialog");
    await approveDialog.getByLabel("Review reason").fill("Run-owned browser approval.");
    await submitAndCheckPending(page, approveDialog.getByRole("button", { name: "Approve application", exact: true }), "Approving application…");
    await expect(page.getByText("Application approved.", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: `Open application for ${runId}`, exact: true })).toHaveCount(0);

    await staleDialog.getByRole("button", { name: "Reject application", exact: true }).click();
    await expect(other).toHaveURL((url) => url.pathname === detail);
    await expect(other.getByText("This application was already decided. No changes were made.")).toBeVisible();
    await expect(other.getByRole("definition").filter({ hasText: /^Approved$/ })).toBeVisible();
    await expect(other.getByRole("button", { name: "Reject application", exact: true })).toHaveCount(0);
  } finally {
    await other.close();
    const cleanup = await Promise.allSettled([reviewerId, ...(applicantId ? [applicantId] : [])]
      .map((id) => deleteFixtureUser(runId, id)));
    if (cleanup.some((result) => result.status === "rejected")) throw new Error("Browser review fixture cleanup failed");
  }
});
