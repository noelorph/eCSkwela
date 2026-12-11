import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { expectAccessiblePage, expectControlAtDoubleZoom } from "../support/accessibility";
import { submitAndCheckPending } from "../support/pending-request";
import { withProviderCondition } from "../support/provider-failure";
import { authenticatorCode } from "../support/authenticator-code";
import {
  provisionFixtureAdministrator,
  createFixtureRunId,
  createFixtureUser,
  deleteFixtureUser,
} from "../support/hosted-project";

test.use({ trace: "off", screenshot: "off", video: "off" });

async function expectNarrowReflow(page: Page): Promise<void> {
  expect(await page.locator("body").evaluate((body) => body.scrollWidth <= innerWidth)).toBe(true);
}

test("NFR-UX-01 E15–E20 administrator verification and review states", async ({ page, browser, baseURL }) => {
  test.setTimeout(120_000);
  const runId = createFixtureRunId();
  const email = `${runId}-ui-admin@example.com`;
  const password = randomUUID();
  const fixtureIds: string[] = [];
  const applicantName = `${runId} ${"Review".repeat(14)}`;
  const applicantEmail = `${runId}-ui-applicant@example.com`;
  const secondApplicantEmail = `${runId}-ui-applicant-two@example.com`;

  try {
    const adminId = await createFixtureUser(runId, email, password);
    fixtureIds.push(adminId);
    const { secret } = await provisionFixtureAdministrator(runId, adminId, email, password);
    fixtureIds.push(await createFixtureUser(runId, applicantEmail, password, {
      full_name: applicantName,
      requested_role: "professor",
    }));

    await page.setViewportSize({ width: 320, height: 760 });
    await page.emulateMedia({ reducedMotion: "reduce" });

    async function signIn(): Promise<void> {
      await page.goto("/sign-in");
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill(password);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(page).toHaveURL(/\/mfa\/challenge$/);
    }

    await signIn();
    await test.step("E15 and E16 existing factor challenge and keyboard recovery help", async () => {
      await withProviderCondition("mfa-factor", async () => {
        await page.reload();
        await expect(page.getByRole("main").getByRole("alert")).toHaveText("Administrator verification is temporarily unavailable.");
        await expect(page.getByLabel("Authenticator code")).toHaveCount(0);
      });
      await page.getByRole("main").getByRole("button", { name: "Try again", exact: true }).click();
      await expect(page.getByLabel("Authenticator code")).toBeVisible();

      await withProviderCondition("access-loading", async () => {
        await page.goto("/mfa/challenge", { waitUntil: "commit" });
        await expect(page.getByRole("status").filter({ hasText: /^Checking administrator access$/ })).toBeVisible();
        await expect(page.getByRole("main").locator(".action-spinner")).toBeVisible();
        await expect(page.getByRole("main").locator(".action-spinner")).toHaveCSS("animation-name", "none");
        await expect(page.getByRole("heading", { name: "Administrator verification" })).toHaveCount(0);
        await expect(page.getByLabel("Authenticator code")).toHaveCount(0);
      });
      await expect(page.getByLabel("Authenticator code")).toBeVisible();
      await page.goto("/mfa/lost");
      await expect(page.getByRole("heading", { name: "Authenticator recovery" })).toBeFocused();
      const back = page.getByRole("link", { name: "Back to verification" });
      await expectControlAtDoubleZoom(page, back);
      await expectAccessiblePage(page);
      await back.click();
      await expect(page).toHaveURL(/\/mfa\/challenge$/);
      await expect(page.getByRole("button", { name: "Set up an authenticator" })).toHaveCount(0);
      await expect(page.locator("code")).toHaveCount(0);
      await expect(page.getByLabel("Authenticator code")).toHaveValue("");
      const challenge = page.getByRole("main");
      const help = challenge.getByText("Lost your authenticator?", { exact: true });
      const recoveryStatus = challenge.getByText(/Owner-assisted factor reset is currently unavailable/);
      await expect(recoveryStatus).toBeHidden();
      await help.focus();
      await page.keyboard.press("Enter");
      await expect(recoveryStatus).toBeVisible();
      await expectControlAtDoubleZoom(page, help);
      await expectNarrowReflow(page);
      await expectAccessiblePage(page);
      await page.keyboard.press("Enter");
      await expect(recoveryStatus).toBeHidden();
      const codeField = page.getByLabel("Authenticator code");
      await expect(codeField).toHaveAttribute("inputmode", "numeric");
      await expect(codeField).toHaveAttribute("autocomplete", "one-time-code");
      await expectControlAtDoubleZoom(page, page.getByRole("button", { name: "Verify code", exact: true }));
      await codeField.fill("123");
      await page.getByRole("button", { name: "Verify code", exact: true }).click();
      await expect(codeField).toBeFocused();
      expect(await codeField.evaluate((input: HTMLInputElement) => input.validity.patternMismatch)).toBe(true);
      const valid = authenticatorCode(secret);
      await codeField.fill(`${(Number(valid[0]) + 1) % 10}${valid.slice(1)}`);
      await page.getByRole("button", { name: "Verify code", exact: true }).click();
      await expect(page.getByRole("main").getByRole("alert")).toHaveText("Verification failed. Check the code and try again.");
      await expect(codeField).toHaveAccessibleDescription("Verification failed. Check the code and try again.");
      await expect(codeField).toHaveValue("");
      await withProviderCondition("mfa-verify", async () => {
        await codeField.fill(authenticatorCode(secret));
        await page.getByRole("button", { name: "Verify code", exact: true }).click();
        await expect(page.getByRole("alert").filter({ hasText: /^Verification is temporarily unavailable\. Try again in a moment\.$/ })).toBeVisible();
        await expect(codeField).not.toHaveAttribute("aria-invalid", "true");
      });
      await page.getByLabel("Authenticator code").fill(authenticatorCode(secret));
      await submitAndCheckPending(page, page.getByRole("button", { name: "Verify code", exact: true }), "Verifying code");
      await expect(page).toHaveURL(/\/admin$/);
    });

    await withProviderCondition("access-loading", async () => {
      await page.goto("/admin", { waitUntil: "commit" });
      const main = page.getByRole("main");
      const spinner = main.locator(".action-spinner");
      await expect(spinner).toBeVisible();
      const [workspace, indicator] = await Promise.all([main.boundingBox(), spinner.boundingBox()]);
      if (!workspace || !indicator) throw new Error("Overview loading layout is missing");
      expect(indicator.x + indicator.width / 2).toBeCloseTo(workspace.x + workspace.width / 2);
      expect(indicator.y + indicator.height / 2).toBeCloseTo(workspace.y + workspace.height / 2);
    });
    await expect(page.getByRole("heading", { name: "Administrator home" })).toBeVisible();

    let detailPath = "";
    await test.step("E17 empty page and populated desktop table and narrow card", async () => {
      if (process.env.ECSKWELA_TEST_FAILURE_DIR) {
        await withProviderCondition("access", async () => {
          await page.goto("/admin/applications");
          await expect(page.getByRole("main").getByRole("alert")).toHaveText("Applications could not be loaded.");
          await expect(page.getByRole("table")).toHaveCount(0);
          await expect(page).toHaveURL(/\/admin\/applications$/);
        });
        await page.getByRole("main").getByRole("button", { name: "Try again", exact: true }).click();
        await expect(page.getByRole("link", { name: `Open application for ${applicantName}` }).first()).toBeVisible();

        await withProviderCondition("review-empty", async () => {
          await page.goto("/admin/applications");
          await expect(page.getByRole("heading", { name: "No applications are waiting for review." })).toBeVisible();
          await expect(page.getByText("New student and professor applications will appear here when they are submitted.")).toBeVisible();
          await expect(page.getByRole("table")).toHaveCount(0);
        });
        await withProviderCondition("review-loading", async () => {
          await page.goto("/admin/applications?page=9999999", { waitUntil: "commit" });
          const main = page.getByRole("main");
          await expect(main.getByRole("status")).toHaveText("Loading applications");
          const skeletonCards = main.locator('ul[aria-hidden="true"] li');
          await expect(skeletonCards).toHaveCount(5);
          await expect(skeletonCards.getByText("Requested role", { exact: true })).toHaveCount(5);
          await expect(main.getByRole("table")).toHaveCount(0);
        });
        await expect(page.getByText("No pending applications on this page.")).toBeVisible();
      }
      if (process.env.ECSKWELA_TEST_FAILURE_DIR) {
        await withProviderCondition("review-queue", async () => {
          await page.goto("/admin/applications?page=9999999");
          await expect(page.getByRole("main").getByRole("alert")).toHaveText("Applications could not be loaded.");
          await expect(page.getByRole("table")).toHaveCount(0);
          await expect(page.getByRole("button", { name: "Try again" })).toBeEnabled();
        });
        await withProviderCondition("review-incomplete", async () => {
          await page.goto("/admin/applications?page=9999999");
          await expect(page.getByRole("main").getByRole("alert")).toHaveText("Applications could not be loaded.");
          await expect(page.getByRole("link", { name: /Open application/ })).toHaveCount(0);
        });
        await page.getByRole("button", { name: "Try again" }).click();
      } else {
        await page.goto("/admin/applications?page=9999999");
      }
      await expect(page.getByText("No pending applications on this page.")).toBeVisible();
      await expect(page.getByRole("list", { name: "Pending applications" })).toHaveCount(0);
      await expectAccessiblePage(page);
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto("/admin/applications");
      const table = page.getByRole("table", { name: "Applications awaiting review" });
      const row = table.getByRole("row").filter({ hasText: applicantEmail });
      await expect(table.getByRole("columnheader", { name: "Requested role" })).toBeVisible();
      await expect(table.getByRole("row").filter({ hasText: runId })).toHaveCount(1);
      await expect(row.getByRole("link", { name: `Open application for ${applicantName}`, exact: true })).toBeVisible();
      await expect(row.getByRole("cell", { name: /^professor$/i })).toBeVisible();
      await expectAccessiblePage(page);

      fixtureIds.push(await createFixtureUser(runId, secondApplicantEmail, password, {
        full_name: `${runId} Second applicant`,
        requested_role: "student",
      }));
      await page.reload();
      await expect(table.getByRole("row").filter({ hasText: runId })).toHaveCount(2);
      await page.setViewportSize({ width: 768, height: 760 });
      await expect(row).toBeVisible();
      await expectNarrowReflow(page);
      await page.setViewportSize({ width: 767, height: 760 });
      await expect(table).toBeHidden();
      const cards = page.getByRole("list", { name: "Pending applications" });
      await expect(cards).toBeVisible();
      await page.setViewportSize({ width: 320, height: 760 });
      await expect(cards.getByRole("listitem").filter({ hasText: runId })).toHaveCount(2);
      const card = cards.getByRole("listitem").filter({ hasText: applicantEmail });
      await expect(card.getByText(applicantName, { exact: true })).toBeVisible();
      await expect(card.getByText("Requested role")).toBeVisible();
      await expect(card.getByText("professor", { exact: true })).toBeVisible();
      await expectNarrowReflow(page);
      await expectAccessiblePage(page);
      const detail = card.getByRole("link", { name: `Open application for ${applicantName}` });
      await expectControlAtDoubleZoom(page, detail);
      const href = await detail.getAttribute("href");
      if (!href) throw new Error("The run-owned application detail link has no destination");
      detailPath = href;
      await detail.click();
      await expect(page).toHaveURL((url) => url.pathname === detailPath);
      await page.getByRole("button", { name: "Approve application", exact: true }).click();
      await expect(page.getByRole("dialog", { name: "Approve application" })).toBeVisible();
      await page.goBack();
      await expect(page).toHaveURL(/\/admin\/applications$/);
      await expect(page.locator("dialog[open]")).toHaveCount(0);
      await detail.focus();
      await expect(detail).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL((url) => url.pathname === detailPath);
    });

    await test.step("E18 detail and E19 confirmation concern one named applicant", async () => {
      await expect(page.getByRole("heading", { name: "Review application", level: 1 })).toBeVisible();
      await expect(page.getByRole("definition").filter({ hasText: applicantEmail })).toBeVisible();
      await expect(page.getByText("Pending review", { exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { name: applicantName, exact: true, level: 2 })).toBeVisible();
      await expectControlAtDoubleZoom(page, page.getByRole("button", { name: "Approve application", exact: true }));
      await expectNarrowReflow(page);
      await expectAccessiblePage(page);
      await withProviderCondition("review-loading", async () => {
        await page.goto(detailPath, { waitUntil: "commit" });
        await expect(page.getByRole("main").getByRole("status")).toHaveText("Loading application");
        await expect(page.getByRole("button", { name: "Approve application" })).toHaveCount(0);
      });

      const approve = page.getByRole("button", { name: "Approve application", exact: true });
      await approve.focus();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog", { name: "Approve application" });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText(`Approve ${applicantName}’s professor application?`)).toHaveCount(1);
      await expect(dialog.getByLabel("Review reason")).toHaveValue("");
      await expect(dialog.getByRole("button", { name: "Approve application" })).toHaveCount(1);
      await expect(dialog.getByRole("list")).toHaveCount(0);
      await expect(dialog.getByRole("heading")).toBeFocused();
      const reason = dialog.getByLabel("Review reason");
      const confirm = dialog.getByRole("button", { name: "Approve application", exact: true });
      await page.keyboard.press("Shift+Tab");
      await expect(confirm).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(reason).toBeFocused();
      await reason.fill("Evidence for this disposable applicant.");
      await withProviderCondition("review-decision", async () => {
        await submitAndCheckPending(page, confirm, "Approving application", async () => {
          await page.keyboard.press("Escape");
          await expect(dialog).toBeVisible();
        });
        const message = "The decision could not be confirmed. Refresh this application to check its status before trying again.";
        const alert = dialog.getByRole("alert").filter({ hasText: message });
        await expect(alert).toHaveText(message);
        await dialog.getByRole("button", { name: "Dismiss notification" }).click();
        await expect(alert).toHaveCount(0);
        await expect(dialog.getByRole("button", { name: "Refresh application status" })).toBeVisible();
        await expect(reason).toHaveValue("Evidence for this disposable applicant.");
        await expect(confirm).toBeEnabled();
      });
      await expectControlAtDoubleZoom(page, dialog.getByRole("button", { name: "Approve application", exact: true }));
      await expectNarrowReflow(page);
      await expectAccessiblePage(page);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(approve).toBeFocused();
    });

    await test.step("E20 rejection requires a reason and removes review controls after persistence", async () => {
      const reject = page.getByRole("button", { name: "Reject application" });
      await reject.click();
      const dialog = page.getByRole("dialog", { name: "Reject application" });
      await expect(dialog.getByRole("heading")).toBeFocused();
      await dialog.getByRole("button", { name: "Cancel" }).click();
      await expect(dialog).toBeHidden();
      await expect(reject).toBeFocused();
      await page.keyboard.press("Enter");
      const reason = dialog.getByLabel("Review reason");
      const confirm = dialog.getByRole("button", { name: "Reject application" });
      await expect(reason).toHaveValue("");
      await expectControlAtDoubleZoom(page, confirm);
      await expectAccessiblePage(page);
      await confirm.click();
      await expect(reason).toBeFocused();
      expect(await reason.evaluate((field: HTMLTextAreaElement) => field.validity.valueMissing)).toBe(true);

      await reason.fill("   ");
      await confirm.click();
      await expect(dialog.getByRole("alert").filter({ hasText: "Review the highlighted fields." })).toBeFocused();
      await expect(reason).toHaveAccessibleDescription(/Enter a review reason of 1 to 500 characters\./);
      await expect(reason).toHaveValue("   ");
      const rejectionReason = `Run-owned rejection review <strong>${"literal-text".repeat(30)}</strong>`;
      await reason.fill(rejectionReason);
      await expectControlAtDoubleZoom(page, confirm);
      await submitAndCheckPending(page, confirm, "Rejecting application");
      await expect(page.getByRole("status").filter({ hasText: "Application rejected." })).toBeVisible();
      await expect(page.getByRole("link", { name: `Open application for ${applicantName}` })).toHaveCount(0);
      if (process.env.ECSKWELA_TEST_FAILURE_DIR) {
        await withProviderCondition("review-reason", async () => {
          await page.goto(detailPath);
          const main = page.getByRole("main");
          await expect(main.getByRole("alert")).toHaveText("Application details could not be loaded.");
          await expect(main.getByText(rejectionReason, { exact: true })).toHaveCount(0);
        });
        await page.getByRole("button", { name: "Try again", exact: true }).click();
      } else {
        await page.goto(detailPath);
      }
      await expect(page.getByText("Rejected", { exact: true })).toBeVisible();
      const recordedReason = page.getByRole("definition").filter({ hasText: rejectionReason });
      await expect(recordedReason).toHaveText(rejectionReason);
      await expect(recordedReason.locator("strong")).toHaveCount(0);
      await expectControlAtDoubleZoom(page, page.getByRole("link", { name: "Return to pending applications" }));
      const anonymous = await browser.newContext({ baseURL });
      try {
        const visitor = await anonymous.newPage();
        await visitor.goto(detailPath);
        await expect(visitor).toHaveURL(/\/restricted$/);
        await expect(visitor.getByText(rejectionReason, { exact: true })).toHaveCount(0);
      } finally {
        await anonymous.close();
      }
      await expect(page.getByRole("button", { name: /^(Approve|Reject) application$/ })).toHaveCount(0);
      await expectAccessiblePage(page);
    });
  } finally {
    const cleanup = await Promise.allSettled(fixtureIds.map((id) => deleteFixtureUser(runId, id)));
    expect(cleanup.map((result) => result.status)).toEqual(fixtureIds.map(() => "fulfilled"));
  }
});
