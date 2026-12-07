import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Locator } from "@playwright/test";
import { submitAndCheckPending } from "../support/pending-request";
import { withProviderCondition } from "../support/provider-failure";
import { authenticatorCode } from "../support/authenticator-code";
import { expectAccessiblePage, expectControlAtDoubleZoom } from "../support/accessibility";
import {
  assertHostedTestConfiguration, assignFixtureAdministrator, createFixtureRunId, createFixtureUser, deleteFixtureUser,
} from "../support/hosted-project";

test.use({ trace: "off", screenshot: "off", video: "off" });

function labelStart(control: Locator): Promise<number> {
  return control.evaluate((element) => {
    const text = Array.from(element.childNodes).find((node) => node.nodeType === Node.TEXT_NODE);
    if (!text) throw new Error("Expected a text label");
    const range = document.createRange();
    range.selectNodeContents(text);
    return range.getBoundingClientRect().left;
  });
}

test("FR-AUTH-05 and FR-AUTH-06 keep account facts read-only and discard edits after session expiry", async ({ page }) => {
  test.setTimeout(90_000);
  const runId = createFixtureRunId();
  const password = randomUUID();
  const replacement = randomUUID();
  const email = `${runId}-browser-account@example.com`;
  const reviewerEmail = `${runId}-browser-reviewer@example.com`;
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const account = createClient(origin, publishableKey, options);
  const reviewer = createClient(origin, publishableKey, options);
  const fixtureIds: string[] = [];

  async function signIn(credential: string) {
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(credential);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/student$/);
  }

  try {
    fixtureIds.push(await createFixtureUser(runId, email, password, {
      full_name: "Saved fixture name", requested_role: "student",
    }));
    const reviewerId = await createFixtureUser(runId, reviewerEmail, password);
    fixtureIds.push(reviewerId);
    expect((await account.auth.signInWithPassword({ email, password })).error).toBeNull();
    expect((await reviewer.auth.signInWithPassword({ email: reviewerEmail, password })).error).toBeNull();
    const enrollment = await reviewer.auth.mfa.enroll({ factorType: "totp" });
    if (enrollment.error) throw new Error("Could not prepare the browser review fixture");
    expect((await reviewer.auth.mfa.challengeAndVerify({
      factorId: enrollment.data.id, code: authenticatorCode(enrollment.data.totp.secret),
    })).error).toBeNull();
    await assignFixtureAdministrator(runId, reviewerId, reviewer, enrollment.data.id);
    const application = await account.from("account_applications").select("id").single();
    if (application.error) throw new Error("Could not read the browser account fixture");
    expect((await reviewer.rpc("review_application_decision", {
      application_id: application.data.id, decision: "approved", decision_reason: runId,
    })).error).toBeNull();

    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto("/sign-in");
    await page.getByRole("button", { name: "Theme: Light" }).click();
    await signIn(password);
    const menu = page.getByRole("button", { name: "Account menu" });
    const profile = page.getByRole("link", { name: "Profile settings" });
    const signOut = page.getByRole("button", { name: "Sign out", exact: true });
    for (const width of [1280, 320]) {
      await page.setViewportSize({ width, height: 740 });
      await menu.press("Enter");
      await expect(profile).toBeVisible();
      await profile.press("Tab");
      const theme = page.getByRole("button", { name: /^Theme: / });
      await expect(theme).toBeFocused();
      await expect(theme).toHaveAccessibleName(width === 1280 ? "Theme: Dark" : "Theme: Light");
      await theme.press("Enter");
      await expect(theme).toHaveAccessibleName(width === 1280 ? "Theme: Light" : "Theme: Dark");
      await theme.press("Tab");
      await expect(signOut).toBeFocused();
      if (width === 1280) {
        const home = page.getByRole("navigation").getByRole("link", { name: "Home", exact: true });
        expect(await labelStart(profile)).toBe(await labelStart(home));
      }
      expect(await labelStart(signOut)).toBe(await labelStart(profile));
      await profile.press("Escape");
      await expect(menu).toBeFocused();
    }
    await withProviderCondition("access-loading", async () => {
      await page.goto("/student", { waitUntil: "commit" });
      await expect(page.getByRole("status").filter({ hasText: /^Loading student home$/ })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Student home" })).toHaveCount(0);
    });
    await expect(page.getByRole("heading", { name: "Student home" })).toBeFocused();
    for (const [path, heading] of [["/student", "Student home"], ["/student/courses", "Browse courses"]] as const) {
      await withProviderCondition("access", async () => {
        await page.goto(path);
        await expect(page.getByRole("main").getByRole("alert")).toHaveText("Your access could not be checked. Try again in a moment.");
        await expect(page.getByRole("heading", { name: heading, exact: true })).toHaveCount(0);
      });
      await page.getByRole("main").getByRole("button", { name: "Try again", exact: true }).click();
      await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    }
    await withProviderCondition("access-denied", async () => {
      await page.goto("/student");
      await expect(page).toHaveURL(/\/restricted$/);
      await expect(page.getByRole("main").getByRole("button", { name: "Try again" })).toHaveCount(0);
    });
    await page.goto("/student");
    await expectControlAtDoubleZoom(page, menu);
    await expectAccessiblePage(page);
    await menu.focus();
    await menu.press("Enter");
    await expect(menu).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(menu).toBeFocused();
    await menu.press("Space");
    await expectControlAtDoubleZoom(page, page.getByRole("link", { name: "Profile settings" }));
    await expectAccessiblePage(page);
    await page.getByRole("link", { name: "Profile settings" }).click();
    const facts = page.getByRole("region", { name: "Account details" });
    await expect(facts.getByRole("definition").filter({ hasText: email })).toBeVisible();
    await expect(facts.getByRole("definition").first()).toContainText("Saved fixture name");
    await expect(facts.getByRole("definition").filter({ hasNot: page.getByRole("button", { name: "Edit name" }) }))
      .toHaveText([email, "student", "Approved", "Active"]);
    await expect(facts.getByRole("textbox")).toHaveCount(0);
    await expectControlAtDoubleZoom(page, facts.getByRole("definition").first());

    const changePassword = page.getByRole("button", { name: "Change password", exact: true });
    const passwordDialog = page.getByRole("dialog", { name: "Change password" });
    await changePassword.click();
    await passwordDialog.getByLabel("New password", { exact: true }).fill(replacement);
    await page.goBack();
    await expect(page.getByRole("heading", { name: "Student home" })).toBeVisible();
    await page.goForward();
    await expect(passwordDialog).toHaveCount(0);
    await expect(page.getByLabel("New password", { exact: true })).toHaveCount(0);
    await changePassword.click();
    await expect(passwordDialog.getByLabel("New password", { exact: true })).toHaveValue("");
    await passwordDialog.getByRole("button", { name: "Cancel" }).click();

    const main = page.getByRole("main");
    const profileHeading = main.getByRole("heading", { name: "Profile settings" });
    const loadedPanels = main.getByRole("region", { name: /^(Personal information|Security)$/ });
    const placeholders = main.locator('section[aria-hidden="true"]');
    for (const [width, condition] of [[1280, "access-loading"], [320, "profile-loading"]] as const) {
      await page.setViewportSize({ width, height: 740 });
      await page.evaluate(() => window.scrollTo(0, 0));
      const headingBounds = await profileHeading.boundingBox();
      const panelBounds = await Promise.all([loadedPanels.nth(0).boundingBox(), loadedPanels.nth(1).boundingBox()]);
      await page.goto("/student");
      await expect(menu).toBeVisible();
      const nav = width === 1280
        ? page.getByRole("navigation", { name: "Student" })
        : page.getByRole("button", { name: "Open navigation" });
      await withProviderCondition(condition, async () => {
        if (condition === "access-loading") {
          await menu.click();
          await profile.click();
        } else {
          await page.goto("/student/settings/profile", { waitUntil: "commit" });
        }
        await expect(main.getByRole("status")).toHaveText("Loading profile");
        await expect(nav).toBeVisible();
        await expect(placeholders).toHaveCount(2);
        expect(await profileHeading.boundingBox()).toEqual(headingBounds);
        expect(await Promise.all([placeholders.nth(0).boundingBox(), placeholders.nth(1).boundingBox()])).toEqual(panelBounds);
        await expect(facts).toHaveCount(0);
      });
      await expect(facts).toBeVisible();
    }
    await page.setViewportSize({ width: 320, height: 740 });
    for (const condition of ["access", "profile-read", "profile-missing"] as const) {
      await withProviderCondition(condition, async () => {
        await page.reload();
        await expect(page.getByRole("main").getByRole("alert")).toHaveText("Profile details could not be loaded.", { timeout: 15_000 });
        await expect(page.getByLabel("Full name")).toHaveCount(0);
        await expect(facts).toHaveCount(0);
      });
      await page.getByRole("button", { name: "Try again", exact: true }).click();
      await expect(facts).toBeVisible();
    }
    const editName = page.getByRole("button", { name: "Edit name", exact: true });
    await expectControlAtDoubleZoom(page, editName);
    await expectAccessiblePage(page);

    await editName.click();
    const nameDialog = page.getByRole("dialog", { name: "Edit name" });
    const name = nameDialog.getByLabel("Full name");
    const savedName = facts.getByRole("definition").first();
    await expect(name).toHaveValue("Saved fixture name");
    const save = nameDialog.getByRole("button", { name: "Save name", exact: true });
    await name.fill("Unsaved provider-outage fixture name");
    await withProviderCondition("profile-save", async () => {
      await save.click();
      const message = "Your profile update could not be confirmed. Try saving your changes again in a moment.";
      await expect(page.getByRole("alert").filter({ hasText: message })).toHaveText(message);
      await expect(name).toHaveValue("Unsaved provider-outage fixture name");
      await expect(save).toBeEnabled();
    });
    await name.fill("   ");
    await submitAndCheckPending(page, save, "Saving changes", async () => {
      await expect(name).toHaveAttribute("readonly", "");
      await expect(nameDialog.getByRole("button", { name: "Cancel" })).toBeDisabled();
      await page.keyboard.press("Escape");
      await expect(nameDialog).toBeVisible();
      await name.press("Enter");
    });
    await expect(name).toHaveValue("   ");
    await expect(name).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByRole("main").getByRole("alert").filter({ hasText: "Check your full name." })).toBeFocused();
    await name.fill("Long display name ".repeat(10).trim());
    await expectControlAtDoubleZoom(page, save);
    await name.fill("Discard this fixture draft");
    expect((await account.auth.signOut({ scope: "global" })).error).toBeNull();
    page.once("dialog", (dialog) => dialog.accept());
    await save.click();
    await expect(page).toHaveURL(/\/sign-in\?session=expired$/);
    await expect(page.getByRole("status").filter({ hasText: "Unsaved name changes were discarded." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeFocused();

    await signIn(password);
    await page.goto("/settings/profile");
    await expect(savedName).toContainText("Saved fixture name");
    await expectControlAtDoubleZoom(page, changePassword);
    await changePassword.click();
    const current = passwordDialog.getByLabel("Current password");
    const next = passwordDialog.getByLabel("New password", { exact: true });
    const confirmation = passwordDialog.getByLabel("Confirm new password");
    await expect(next).toHaveValue("");
    await expect(current).toHaveValue("");
    await expect(confirmation).toHaveValue("");
    const change = passwordDialog.getByRole("button", { name: "Save password", exact: true });
    await expectControlAtDoubleZoom(page, change);
    await current.fill(password);
    await next.fill(replacement);
    await confirmation.fill(password);
    await change.click();
    await expect(confirmation).toHaveAccessibleDescription("Enter the same new password again.");
    await expect(page.getByRole("alert").filter({ hasText: "Review the highlighted fields." })).toBeFocused();
    await current.fill(password);
    await next.fill(replacement);
    await confirmation.fill(replacement);
    await withProviderCondition("auth-password-update", async () => {
      await change.click();
      const message = "Your password change could not be confirmed. Try again in a moment or request a password reset.";
      await expect(page.getByRole("alert").filter({ hasText: message })).toHaveText(message);
      await expect(page.getByRole("link", { name: "Request a password reset" })).toBeVisible();
      await expect(change).toBeEnabled();
    });
    await current.fill(password);
    await next.fill(replacement);
    await confirmation.fill(replacement);
    await submitAndCheckPending(page, change, "Changing password", async () => {
      await expect(current).toHaveAttribute("readonly", "");
      await expect(passwordDialog.getByRole("button", { name: "Cancel" })).toBeDisabled();
      await page.keyboard.press("Escape");
      await expect(passwordDialog).toBeVisible();
      await current.press("Enter");
    });
    await expect(passwordDialog).toHaveCount(0);
    await expect(changePassword).toBeFocused();
    await expect(page.getByText("Password changed.", { exact: true })).toBeVisible();
    await expect(page.getByLabel("New password", { exact: true })).toHaveCount(0);
    await expect(savedName).toContainText("Saved fixture name");

    await menu.click();
    const retry = page.getByRole("button", { name: "Retry sign-out", exact: true });
    if (process.env.ECSKWELA_TEST_FAILURE_DIR) {
      await withProviderCondition("sign-out", async () => {
        await submitAndCheckPending(page, signOut, "Signing out", async () => {
          expect(await labelStart(signOut)).toBe(await labelStart(profile));
        });
        await expect(page.getByRole("alert").filter({ hasText: /^We could not confirm sign-out\. Try again\.$/ })).toBeVisible();
        await expect(page).toHaveURL(/\/settings\/profile$/);
        await expect(savedName).toContainText("Saved fixture name");
        await expect(retry).toBeEnabled();
        expect(await labelStart(retry)).toBe(await labelStart(profile));
        await expectControlAtDoubleZoom(page, retry);
      });
      await retry.click();
    } else {
      await signOut.click();
    }
    await expect(page).toHaveURL(/\/sign-in$/);
    await expect(page.getByRole("button", { name: "Theme: Dark" })).toBeVisible();
    await page.goto("/settings/profile");
    await expect(editName).toHaveCount(0);
  } finally {
    const cleanup = await Promise.allSettled(fixtureIds.map((id) => deleteFixtureUser(runId, id)));
    if (cleanup.some((result) => result.status === "rejected")) throw new Error("Browser account fixture cleanup failed");
  }
});
