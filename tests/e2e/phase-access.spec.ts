import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { submitAndCheckPending } from "../support/pending-request";
import { expectAccessiblePage, expectControlAtDoubleZoom } from "../support/accessibility";
import { authenticatorCode } from "../support/authenticator-code";
import { withProviderCondition } from "../support/provider-failure";
import {
  assertHostedTestConfiguration,
  provisionFixtureAdministrator,
  createFixtureConfirmation,
  createFixtureRecoveryToken,
  createFixtureRunId,
  createFixtureUser,
  deleteFixtureUser,
} from "../support/hosted-project";

test.use({ trace: "off", screenshot: "off", video: "off" });

async function signIn(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function openProfileSettings(page: Page): Promise<void> {
  const accountMenu = page.getByRole("button", { name: "Account menu" });
  await accountMenu.press("Enter");
  await expect(accountMenu).toHaveAttribute("aria-expanded", "true");
  const profile = page.getByRole("link", { name: "Profile settings" });
  await expect(profile).toBeVisible();
  await accountMenu.press("Tab");
  await expect(profile).toBeFocused();
  await profile.press("Enter");
}

test("FR-AUTH-04 shows the same sign-in error for invalid credentials, unconfirmed email, and missing access", async ({ page }) => {
  test.setTimeout(60_000);
  const runId = createFixtureRunId();
  const password = randomUUID();
  const withoutAccess = `${runId}-without-access@example.com`;
  const unconfirmed = `${runId}-unconfirmed@example.com`;
  const ids: string[] = [];

  try {
    ids.push(await createFixtureUser(runId, withoutAccess, password));
    ids.push((await createFixtureConfirmation(runId, unconfirmed, password)).userId);

    for (const email of [`${runId}-unknown@example.com`, unconfirmed, withoutAccess]) {
      await signIn(page, email, password);
      await expect(page).toHaveURL(/\/sign-in$/);
      await expect(page.getByRole("alert").filter({ hasText: /^Sign-in failed\. Check your email and password\.$/ })).toBeVisible();
      const hasAuthCookie = (await page.context().cookies()).some(({ name }) => name.startsWith("sb-"));
      expect(hasAuthCookie).toBe(false);
    }
    await withProviderCondition("auth-password-sign-in", async () => {
      await signIn(page, withoutAccess, password);
      await expect(page.getByRole("alert").filter({ hasText: /^Sign-in is temporarily unavailable\. Try again in a moment\.$/ })).toBeVisible();
      await expect(page).toHaveURL(/\/sign-in$/);
      expect((await page.context().cookies()).some(({ name }) => name.startsWith("sb-"))).toBe(false);
    });
  } finally {
    const cleanup = await Promise.allSettled(ids.map((id) => deleteFixtureUser(runId, id)));
    if (cleanup.some((result) => result.status === "rejected")) throw new Error("Sign-in fixture cleanup failed");
  }
});

test("FR-AUTH-02 shows an approval committed during application status refresh", async ({ page, browser, baseURL }) => {
  test.setTimeout(60_000);
  const runId = createFixtureRunId();
  const password = randomUUID();
  const applicantEmail = `${runId}-refresh@example.com`;
  const adminEmail = `${runId}-refresh-admin@example.com`;
  const applicantName = `${runId} Refresh Applicant`;
  const ids: string[] = [];
  const adminContext = await browser.newContext({ baseURL });
  try {
    ids.push(await createFixtureUser(runId, applicantEmail, password, {
      full_name: applicantName,
      requested_role: "student",
    }));
    const adminId = await createFixtureUser(runId, adminEmail, password);
    ids.push(adminId);
    const { secret } = await provisionFixtureAdministrator(runId, adminId, adminEmail, password);

    await signIn(page, applicantEmail, password);
    const status = page.getByRole("definition").filter({ hasText: /^Pending review$/ });
    await expect(status).toBeVisible();
    const admin = await adminContext.newPage();
    await signIn(admin, adminEmail, password);
    await expect(admin).toHaveURL(/\/mfa\/challenge$/);
    await admin.getByLabel("Authenticator code").fill(authenticatorCode(secret));
    await admin.getByRole("button", { name: "Verify code" }).click();
    await expect(admin).toHaveURL(/\/admin$/);
    await admin.getByRole("link", { name: "Review applications" }).click();
    await admin.getByRole("link", { name: `Open application for ${applicantName}` }).click();
    await admin.getByRole("button", { name: "Approve application" }).click();
    const approval = admin.getByRole("dialog");
    await approval.getByLabel("Review reason").fill("Approved isolated refresh fixture.");

    await withProviderCondition("application-decision", async (requestArrived) => {
      await page.getByRole("button", { name: "Refresh status", exact: true }).click();
      await expect.poll(requestArrived).toBe(true);
      await expect(status).toBeVisible();
      await expect(page.getByRole("link", { name: "Continue", exact: true })).toHaveCount(0);
      await approval.getByRole("button", { name: "Approve application" }).click();
      await expect(admin.getByRole("status").filter({ hasText: "Application approved." })).toBeVisible();
    });

    await expect(page.getByRole("definition").filter({ hasText: /^Approved$/ })).toBeVisible();
    await expect(page).toHaveURL(/\/application-status$/);
    await expect(page.getByRole("link", { name: "Continue", exact: true })).toHaveAttribute("href", "/student");
  } finally {
    const cleanup = await Promise.allSettled([
      adminContext.close(),
      ...ids.map((id) => deleteFixtureUser(runId, id)),
    ]);
    const failures = cleanup.filter((result) => result.status === "rejected");
    if (failures.length) throw new AggregateError(failures.map((failure) => failure.reason), "Refresh fixture cleanup failed");
  }
});

test("FR-AUTH-01–05 and FR-ROLE-04 approve a confirmed applicant and persist account changes", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000);
  page.setDefaultTimeout(10_000);
  page.setDefaultNavigationTimeout(15_000);
  const runId = createFixtureRunId();
  const password = randomUUID();
  const recoveredPassword = randomUUID();
  const changedPassword = randomUUID();
  const studentEmail = `${runId}-student@example.com`;
  const adminEmail = `${runId}-admin@example.com`;
  const rejectedEmail = `${runId}-rejected@example.com`;
  const professorEmail = `${runId}-professor@example.com`;
  const studentName = `${runId} Student`;
  const rejectedName = `${runId} Rejected`;
  const professorName = `${runId} Professor`;
  const fixtureIds: string[] = [];
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const student = createClient(origin, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const adminContext = await browser.newContext({ baseURL, viewport: { width: 375, height: 800 } });
  const admin = await adminContext.newPage();
  admin.setDefaultTimeout(10_000);
  admin.setDefaultNavigationTimeout(15_000);

  try {
    const { studentId, adminId, secret } = await test.step("Provision confirmed applicants and administrator", async () => {
      // Confirmed fixtures let the journey exercise approval without requiring live SMTP.
      const studentId = await createFixtureUser(runId, studentEmail, password, {
        full_name: studentName,
        requested_role: "student",
      });
      fixtureIds.push(studentId);
      fixtureIds.push(await createFixtureUser(runId, rejectedEmail, password, {
        full_name: rejectedName,
        requested_role: "professor",
      }));
      fixtureIds.push(await createFixtureUser(runId, professorEmail, password, {
        full_name: professorName,
        requested_role: "professor",
      }));
      const adminId = await createFixtureUser(runId, adminEmail, password);
      fixtureIds.push(adminId);
      const { secret } = await provisionFixtureAdministrator(runId, adminId, adminEmail, password);
      return { studentId, adminId, secret };
    }, { timeout: 35_000 });

    await test.step("Recover and reset the confirmed applicant password", async () => {
      const token = await createFixtureRecoveryToken(runId, studentEmail);
      await page.goto(`/auth/recovery?type=recovery&token_hash=${encodeURIComponent(token)}`)
        .catch(() => { throw new Error("Could not open the fixture recovery route"); });
      await page.getByRole("button", { name: "Continue to reset password", exact: true }).click();
      await expect.poll(() => new URL(page.url()).pathname).toBe("/reset-password");
      await expectAccessiblePage(page);
      await page.getByLabel("New password").fill(recoveredPassword);
      await page.getByLabel("Confirm password").fill(recoveredPassword);
      await submitAndCheckPending(page, page.getByRole("button", { name: "Update password", exact: true }), "Updating password");
      await expect(page).toHaveURL(/\/sign-in(?:\?password=changed)?$/);
      await expect(page.getByRole("status").filter({ hasText: /^Password updated\. Sign in with your new password\.$/ })).toBeVisible();
    }, { timeout: 30_000 });

    const pendingGuidance = await test.step("Check pending access and application recovery", async () => {
      await signIn(page, studentEmail, recoveredPassword);
      await expect(page).toHaveURL(/\/application-status$/);
      const pendingGuidance = page.getByText(/Your student application is pending review\./);
      await expect(pendingGuidance).toBeVisible();
      await test.step("E04 presents one application status rather than a collection", async () => {
        const main = page.getByRole("main");
        await expect(main.getByRole("definition").filter({ hasText: /^Pending review$/ })).toHaveCount(1);
        await expect(main.getByRole("definition").filter({ hasText: /^Student$/ })).toHaveCount(1);
        await expect(main.getByRole("table")).toHaveCount(0);
      });
      await expectAccessiblePage(page);
      await test.step("E04 shows initial loading and handles unavailable, missing, or inconsistent status", async () => {
        await withProviderCondition("application-loading", async () => {
          await page.goto("/application-status", { waitUntil: "commit" });
          await expect(page.getByRole("status").filter({ hasText: /^Checking your application$/ })).toBeVisible();
          await expect(page.getByRole("main").locator(".action-spinner")).toBeVisible();
          await expect(page.getByRole("link", { name: "Continue", exact: true })).toHaveCount(0);
        });
        await expect(pendingGuidance).toBeVisible();
        await withProviderCondition("application-read", async () => {
          await page.goto("/application-status");
          await expect(page.getByRole("main").getByRole("alert")).toHaveText("Application status could not be loaded.");
          await expect(page.getByRole("definition")).toHaveCount(0);
        });
        await page.getByRole("button", { name: "Try again", exact: true }).click();
        await expect(pendingGuidance).toBeVisible();
        for (const condition of ["application-missing", "application-invalid"] as const) {
          await withProviderCondition(condition, async () => {
            await page.goto("/application-status");
            await expect(page).toHaveURL(/\/restricted$/);
            await expect(page.getByRole("definition")).toHaveCount(0);
            await expect(page.getByRole("link", { name: "Continue", exact: true })).toHaveCount(0);
          });
        }
      });
      await page.goto("/settings/profile");
      await expect(page.getByText("Sign in with an approved account to view your profile.")).toBeVisible();
      const pendingLogin = await student.auth.signInWithPassword({
        email: studentEmail,
        password: recoveredPassword,
      });
      expect(pendingLogin.error).toBeNull();
      expect(await student.rpc("current_access_role")).toMatchObject({ data: null, error: null });
      const application = await student.from("account_applications").select("id").eq("profile_id", studentId)
        .single();
      if (application.error) throw new Error("Could not read the pending fixture application");
      const unauthorizedDecision = await student.rpc("review_application_decision", {
        application_id: application.data.id,
        decision: "approved",
        decision_reason: "Attempt by applicant.",
      });
      expect(unauthorizedDecision.error?.code).toBe("42501");
      await page.goto("/application-status");
      return pendingGuidance;
    }, { timeout: 35_000 });

    await test.step("Check the administrator restriction without MFA", async () => {
      await signIn(admin, adminEmail, password);
      await expect(admin).toHaveURL(/\/mfa\/challenge$/, { timeout: 15_000 });
      await admin.goto("/admin");
      await expect(admin).toHaveURL(/\/restricted$/);
      await expect(admin.getByRole("heading", { name: "Administrator home" })).toHaveCount(0);
      await admin.goto("/admin/applications");
      await expect(admin).toHaveURL(/\/restricted$/);
      await expect(admin.getByRole("heading", { name: "This account cannot access approved features" })).toBeVisible();
      await expect(admin.getByRole("heading", { name: "Pending applications" })).toHaveCount(0);
      await expect(admin.getByRole("link", { name: "Request password reset" })).toHaveAttribute("href", "/forgot-password");
      await expect(admin.getByRole("button", { name: "Sign out" })).toBeVisible();
      await expect(admin.getByRole("button", { name: "Account menu" })).toHaveCount(0);
    }, { timeout: 20_000 });

    await test.step("Check restricted administrator page accessibility", async () => {
      await expectAccessiblePage(admin);
    }, { timeout: 15_000 });

    await test.step("Check the failed administrator sign-out and retry control", async () => {
      await withProviderCondition("sign-out", async () => {
        await submitAndCheckPending(admin, admin.getByRole("button", { name: "Sign out", exact: true }), "Signing out", async () => {
          await expect(admin.getByRole("heading", { name: "This account cannot access approved features" })).toBeVisible();
        });
        await expect(admin.getByRole("alert").filter({ hasText: /^We could not confirm sign-out\. Try again\.$/ })).toBeVisible();
        await expect(admin.getByRole("button", { name: "Retry sign-out", exact: true })).toBeEnabled();
      });
    }, { timeout: 15_000 });

    await test.step("Verify the administrator authenticator", async () => {
      await admin.goto("/mfa");
      await admin.getByLabel("Authenticator code").fill(authenticatorCode(secret));
      await admin.getByRole("button", { name: "Verify code" }).click();
      await expect(admin).toHaveURL(/\/admin$/);
    }, { timeout: 20_000 });

    await test.step("Approve the student applicant", async () => {
      await admin.getByRole("link", { name: "Review applications" }).click();
      await admin.getByRole("link", { name: `Open application for ${studentName}` }).click();
      await admin.getByRole("button", { name: "Approve application" }).click();
      const approval = admin.getByRole("dialog");
      await approval.getByLabel("Review reason").fill("Approved isolated journey fixture.");
      await approval.getByRole("button", { name: "Approve application" }).click();
      await expect(admin.getByRole("status").filter({ hasText: "Application approved." })).toBeVisible();
      expect(await student.rpc("current_access_role")).toMatchObject({ data: "student", error: null });
    }, { timeout: 20_000 });

    await test.step("Reject an applicant and verify the explanation", async () => {
      await admin.getByRole("link", { name: `Open application for ${rejectedName}` }).click();
      await admin.getByRole("button", { name: "Reject application" }).click();
      const rejection = admin.getByRole("dialog");
      const rejectionReason = `<review> ${"Applicant-facing feedback ".repeat(14).trim()}`;
      await expect(rejection.getByText("The applicant will see this reason.")).toBeVisible();
      await rejection.getByLabel("Review reason").fill(rejectionReason);
      await rejection.getByRole("button", { name: "Reject application" }).click();
      await expect(admin.getByRole("status").filter({ hasText: "Application rejected." })).toBeVisible();

      expect(await student.rpc("applicant_rejection_reason")).toMatchObject({ data: null, error: null });
      const rejectedContext = await browser.newContext({ baseURL, viewport: { width: 320, height: 700 } });
      try {
        const rejectedPage = await rejectedContext.newPage();
        await signIn(rejectedPage, rejectedEmail, password);
        await expect(rejectedPage).toHaveURL(/\/application-status$/);
        await expect(rejectedPage.getByText(rejectionReason, { exact: true })).toBeVisible();
        await expect(rejectedPage.getByRole("definition").filter({ hasText: /^Rejected$/ })).toBeVisible();
        expect(await rejectedPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await expectAccessiblePage(rejectedPage);
        await rejectedPage.setViewportSize({ width: 640, height: 900 });
        await rejectedPage.addStyleTag({ content: "html { zoom: 2; }" });
        const refreshStatus = rejectedPage.getByRole("button", { name: "Refresh status" });
        await refreshStatus.scrollIntoViewIfNeeded();
        await expect(refreshStatus).toBeInViewport({ ratio: 1 });
        expect(await rejectedPage.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
          .toBe(true);
        await rejectedPage.goto("/settings/profile");
        await expect(rejectedPage.getByText("Sign in with an approved account to view your profile.")).toBeVisible();
      } finally {
        await rejectedContext.close();
      }
    }, { timeout: 30_000 });

    await test.step("Approve the professor applicant", async () => {
      await admin.getByRole("link", { name: `Open application for ${professorName}` }).click();
      await admin.getByRole("button", { name: "Approve application" }).click();
      const professorApproval = admin.getByRole("dialog");
      await professorApproval.getByLabel("Review reason").fill("Approved isolated professor fixture.");
      await professorApproval.getByRole("button", { name: "Approve application" }).click();
      await expect(admin.getByRole("status").filter({ hasText: "Application approved." })).toBeVisible();

    }, { timeout: 20_000 });

    await test.step("Verify the approved professor’s role and profile access", async () => {
      const professorContext = await browser.newContext({ baseURL });
      try {
        const professor = await professorContext.newPage();
        professor.setDefaultTimeout(10_000);
        professor.setDefaultNavigationTimeout(15_000);
        await signIn(professor, professorEmail, password);
        await expect(professor).toHaveURL(/\/professor$/);
        await expect(professor.getByRole("heading", { name: "Professor home" })).toBeFocused();
        await expectAccessiblePage(professor);
        await expect(professor.getByRole("main").getByRole("status").filter({
          hasText: /^Your application is approved\.$/,
        })).toBeVisible();
        await test.step("Check the professor’s account control at double zoom", async () => {
          await expectControlAtDoubleZoom(professor, professor.getByRole("button", { name: "Account menu" }));
        });
        await professor.goto("/student");
        await expect(professor).toHaveURL(/\/professor$/);
        await expect(professor.getByRole("heading", { name: "Professor home" })).toBeFocused();
        await openProfileSettings(professor);
        await expect(professor).toHaveURL(/\/professor\/settings\/profile$/);
        await expect(professor.getByRole("definition").filter({ hasText: /^professor$/ })).toBeVisible();
        const editProfessorName = professor.getByRole("button", { name: "Edit name" });
        await editProfessorName.click();
        await expect(professor.getByRole("dialog", { name: "Edit name" }).getByLabel("Full name")).toHaveValue(professorName);
        await professor.keyboard.press("Escape");
        await expect(editProfessorName).toBeFocused();
        await professor.goto("/admin/applications");
        await expect(professor).toHaveURL(/\/restricted$/);
      } finally {
        await professorContext.close();
      }
    }, { timeout: 45_000 });

    await test.step("Refresh the application and open the approved student profile", async () => {
      await expect(pendingGuidance).toBeVisible();
      await submitAndCheckPending(page, page.getByRole("button", { name: "Refresh status", exact: true }),
        "Refreshing status", async () => {
          await expect(pendingGuidance).toBeVisible();
          await expect(page.getByRole("link", { name: "Continue", exact: true })).toHaveCount(0);
        });
      await expect(page).toHaveURL(/\/application-status$/);
      await expect(page.getByRole("definition").filter({ hasText: /^Approved$/ })).toBeVisible();
      const continueLink = page.getByRole("link", { name: "Continue", exact: true });
      await continueLink.focus();
      await expect(continueLink).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/student$/);
      await expectAccessiblePage(page);
      await page.goto("/professor");
      await expect(page).toHaveURL(/\/student$/);
      await expect(page.getByRole("heading", { name: "Student home" })).toBeFocused();
      await openProfileSettings(page);
      await expect(page).toHaveURL(/\/student\/settings\/profile$/);
    }, { timeout: 25_000 });

    await test.step("Persist the student name and verify profile access", async () => {
      await page.setViewportSize({ width: 640, height: 900 });
      const zoom = await page.addStyleTag({ content: "html { zoom: 2; }" });
      const editName = page.getByRole("button", { name: "Edit name", exact: true });
      await editName.scrollIntoViewIfNeeded();
      await expect(editName).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
        .toBe(true);
      await zoom.evaluate((style) => style.parentNode?.removeChild(style));
      await editName.click();
      const nameDialog = page.getByRole("dialog", { name: "Edit name" });
      await nameDialog.getByLabel("Full name").fill(`${studentName} Updated`);
      await submitAndCheckPending(page, nameDialog.getByRole("button", { name: "Save name", exact: true }), "Saving changes");
      await expect(nameDialog).toHaveCount(0);
      await expect(page.getByRole("status").filter({ hasText: "Profile saved." })).toBeVisible();
      expect(await student.from("profiles").select("full_name").eq("id", studentId).single())
        .toMatchObject({ data: { full_name: `${studentName} Updated` }, error: null });
      expect(await student.from("profiles").select("id").eq("id", adminId))
        .toMatchObject({ data: [], error: null });
      expect(await student.from("profiles").update({ full_name: "Denied change" }).eq("id", adminId).select("id"))
        .toMatchObject({ data: [], error: null });

    }, { timeout: 25_000 });

    await test.step("Change the student password and sign in again", async () => {
      await page.getByRole("button", { name: "Change password", exact: true }).click();
      const passwordDialog = page.getByRole("dialog", { name: "Change password" });
      await passwordDialog.getByLabel("Current password").fill(recoveredPassword);
      await passwordDialog.getByLabel("New password", { exact: true }).fill(changedPassword);
      await passwordDialog.getByLabel("Confirm new password").fill(changedPassword);
      await passwordDialog.getByRole("button", { name: "Save password", exact: true }).click();
      await expect(passwordDialog).toHaveCount(0);
      await expect(page.getByRole("status").filter({ hasText: "Password changed." })).toBeVisible();
      await page.goto("/student");
      await expect(page.getByRole("heading", { name: "Student home" })).toBeFocused();
      await page.getByRole("button", { name: "Account menu" }).press("Enter");
      await page.getByRole("button", { name: "Sign out" }).press("Enter");
      await expect(page).toHaveURL(/\/sign-in$/);
      await page.goto("/settings/profile");
      await expect(page.getByText("Sign in with an approved account to view your profile.")).toBeVisible();

      await signIn(page, studentEmail, changedPassword);
      await expect(page).toHaveURL(/\/student$/);
      await expect(page.getByRole("main").getByRole("status").filter({
        hasText: /^Your application is approved\.$/,
      })).toBeVisible();
    }, { timeout: 25_000 });

    await test.step("Revoke sessions and verify expiry", async () => {
      const changedLogin = await student.auth.signInWithPassword({
        email: studentEmail,
        password: changedPassword,
      });
      expect(changedLogin.error).toBeNull();
      expect((await student.auth.signOut({ scope: "global" })).error).toBeNull();
      await page.goto("/settings/profile");
      await expect(page).toHaveURL(/\/sign-in\?session=expired$/);
      await expect(page.getByRole("heading", { name: "Sign in" })).toBeFocused();
    }, { timeout: 20_000 });
  } finally {
    await test.step("Clean up the account journey fixtures", async () => {
      const cleanup = await Promise.allSettled([
        adminContext.close(),
        ...fixtureIds.map((id) => deleteFixtureUser(runId, id)),
      ]);
      const failures = cleanup.filter((result) => result.status === "rejected");
      if (failures.length > 0) {
        throw new AggregateError(failures.map((failure) => failure.reason), "Could not clean up all isolated phase access fixtures");
      }
    }, { timeout: 30_000 });
  }
});
