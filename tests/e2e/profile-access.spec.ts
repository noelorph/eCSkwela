import { expectAccessiblePage } from "../support/accessibility";
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import {
  assertHostedTestConfiguration,
  provisionFixtureAdministrator,
  createFixtureRunId,
  createFixtureUser,
  deleteFixtureUser,
} from "../support/hosted-project";

import { authenticatorCode } from "../support/authenticator-code";

test.use({ actionTimeout: 15_000, navigationTimeout: 20_000, trace: "off", screenshot: "off", video: "off" });

test("FR-ROLE-04 saves an approved student's profile and denies a revoked session", async ({ page }) => {
  test.setTimeout(90_000);
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const runId = createFixtureRunId();
  const password = randomUUID();
  const adminEmail = `${runId}-admin@example.com`;
  const studentEmail = `${runId}-student@example.com`;
  const savedName = "É".repeat(198) + "𐀀";
  const savedNameSummary = page.getByRole("definition").filter({ hasText: savedName });
  const fixtureIds: string[] = [];
  const clientOptions = { auth: { persistSession: false, autoRefreshToken: false } };
  const admin = createClient(origin, publishableKey, clientOptions);
  const student = createClient(origin, publishableKey, clientOptions);

  try {
    const adminId = await createFixtureUser(runId, adminEmail, password);
    fixtureIds.push(adminId);
    const studentId = await createFixtureUser(runId, studentEmail, password, {
      full_name: "Fixture Student",
      requested_role: "student",
    });
    fixtureIds.push(studentId);

    const factor = await provisionFixtureAdministrator(runId, adminId, adminEmail, password);
    const studentSession = await student.auth.signInWithPassword({ email: studentEmail, password });
    expect(studentSession.error).toBeNull();
    const application = await student.from("account_applications").select("id").single();
    expect(application.error).toBeNull();

    await page.goto("/sign-in");
    await page.getByLabel("Email").fill(studentEmail);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/application-status$/);
    await page.setViewportSize({ width: 320, height: 700 });
    await expect(page.getByText(/Your (student|professor) application is pending review\./)).toBeVisible();
    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Refresh status" })).toBeInViewport();
    await expectAccessiblePage(page);
    await page.goto("/settings/profile");
    await expect(page.getByText("Sign in with an approved account to view your profile.")).toBeVisible();
    await page.goto("/application-status");
    await expect(page.getByText(/Your (student|professor) application is pending review\./)).toBeVisible();

    const login = await admin.auth.signInWithPassword({ email: adminEmail, password });
    expect(login.error).toBeNull();
    const adminStateBeforeMfa = await admin.rpc("sign_in_access_state");
    expect(adminStateBeforeMfa.error).toBeNull();
    expect(adminStateBeforeMfa.data).toBe("mfa_required");
    const decision = {
      application_id: application.data?.id,
      decision: "approved",
      decision_reason: runId,
    };

    const hiddenBeforeMfa = await admin.rpc("review_applications", { application_id: application.data?.id });
    expect(hiddenBeforeMfa.error).toBeNull();
    expect(hiddenBeforeMfa.data).toEqual([]);
    const withoutMfa = await admin.rpc("review_application_decision", decision);
    expect(withoutMfa.error?.code).toBe("42501");

    const verification = await admin.auth.mfa.challengeAndVerify({
      factorId: factor.factorId,
      code: authenticatorCode(factor.secret),
    });
    expect(verification.error).toBeNull();
    const adminStateAfterMfa = await admin.rpc("sign_in_access_state");
    expect(adminStateAfterMfa.error).toBeNull();
    expect(adminStateAfterMfa.data).toBe("admin");

    const pending = await admin.rpc("review_applications", { application_id: application.data?.id });
    expect(pending.error).toBeNull();
    expect(pending.data).toEqual([expect.objectContaining({
      full_name: "Fixture Student",
      email: studentEmail,
      status: "pending",
    })]);

    const secondClient = createClient(origin, publishableKey, {
      accessToken: async () => verification.data?.access_token ?? null,
    });
    const [concurrent, duringApproval] = await Promise.all([
      Promise.all([
        admin.rpc("review_application_decision", decision),
        secondClient.rpc("review_application_decision", decision),
      ]),
      student.rpc("current_access_role"),
    ]);
    expect(duringApproval.error).toBeNull();
    expect([null, "student"]).toContain(duringApproval.data);
    expect(concurrent.map((result) => result.error)).toEqual([null, null]);
    expect(concurrent.map((result) => result.data)).toEqual(expect.arrayContaining([
      { status: "approved", applied: true },
      { status: "approved", applied: false },
    ]));
    const replay = await admin.rpc("review_application_decision", { ...decision, decision: "rejected" });
    expect(replay.error).toBeNull();
    expect(replay.data).toEqual({ status: "approved", applied: false });
    const afterApproval = await student.rpc("current_access_role");
    expect(afterApproval.error).toBeNull();
    expect(afterApproval.data).toBe("student");
    const studentReview = await student.rpc("review_applications", { application_id: application.data?.id });
    expect(studentReview).toMatchObject({ data: [], error: null });
    const studentDecision = await student.rpc("review_application_decision", decision);
    expect(studentDecision.error?.code).toBe("42501");

    await expect(page.getByText(/Your (student|professor) application is pending review\./)).toBeVisible();
    let releaseRefresh!: () => void;
    const refreshGate = new Promise<void>((resolve) => { releaseRefresh = resolve; });
    await page.route("**/application-status", async (route) => {
      if (route.request().method() === "POST") await refreshGate;
      await route.continue();
    });
    try {
      await page.getByRole("button", { name: "Refresh status" }).click();
      await expect(page.getByRole("button", { name: "Refresh status" })).toBeDisabled();
      await expect(page.getByText(/Your (student|professor) application is pending review\./)).toBeVisible();
      await expect(page.getByRole("link", { name: "Continue", exact: true })).toHaveCount(0);
    } finally {
      releaseRefresh();
    }
    await expect(page).toHaveURL(/\/application-status$/);
    await expect(page.getByRole("definition").filter({ hasText: /^Approved$/ })).toBeVisible();
    await page.getByRole("link", { name: "Continue", exact: true }).click();
    await expect(page).toHaveURL(/\/student$/);
    await page.goto("/professor");
    await expect(page).toHaveURL(/\/student$/);
    await expect(page.getByRole("heading", { name: "Student home" })).toBeVisible();
    await expectAccessiblePage(page);
    const menu = page.getByRole("button", { name: "Account menu" });
    await expect(menu).toContainText("Fixture Student");
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await menu.focus();
    await page.keyboard.press("Enter");
    await expect(menu).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Profile settings" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toBeFocused();
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await menu.click();
    await page.getByRole("link", { name: "Profile settings" }).click();
    const profilePath = /\/student\/settings\/profile$/;
    await expect(page).toHaveURL(profilePath);
    const facts = page.getByRole("region", { name: "Account details" });
    await expect(facts.getByRole("definition").first()).toContainText("Fixture Student");
    await expect(facts.getByRole("definition").filter({ hasNot: page.getByRole("button", { name: "Edit name" }) }))
      .toHaveText([studentEmail, "student", "Approved", "Active"]);
    const editName = page.getByRole("button", { name: "Edit name", exact: true });
    const changePassword = page.getByRole("button", { name: "Change password", exact: true });
    await expect(page.getByLabel("Full name")).toHaveCount(0);
    await expect(page.getByLabel("Current password")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await expectAccessiblePage(page);

    await editName.press("Enter");
    const editor = page.getByRole("dialog", { name: "Edit name" });
    const name = editor.getByLabel("Full name");
    const saveName = editor.getByRole("button", { name: "Save name" });
    await expect(name).toHaveValue("Fixture Student");
    await expect(name).toBeFocused();
    expect(await name.evaluate((input: HTMLInputElement) => [input.selectionStart, input.selectionEnd]))
      .toEqual([0, "Fixture Student".length]);
    await expect(saveName).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(editor).toHaveCount(0);
    await expect(editName).toBeFocused();
    await editName.click();
    await expectAccessiblePage(page);
    await name.fill("   ");
    await saveName.click();
    await expect(name).toHaveAccessibleDescription("Enter your full name.");
    await expect(name).toHaveValue("   ");
    await name.fill("Unsaved Fixture Student");
    await expect(editor.getByText("You have unsaved name changes.")).toBeVisible();
    await page.keyboard.press("Escape");
    const confirmDiscard = page.getByRole("dialog", { name: "Discard name changes?" });
    const keepEditing = confirmDiscard.getByRole("button", { name: "Keep editing" });
    await expect(keepEditing).toBeFocused();
    await keepEditing.press("Enter");
    await expect(name).toBeFocused();
    await expect(name).toHaveValue("Unsaved Fixture Student");
    await editor.getByRole("button", { name: "Cancel" }).click();
    await confirmDiscard.getByRole("button", { name: "Discard changes" }).click();
    await expect(confirmDiscard).toHaveCount(0);
    await expect(editName).toBeFocused();
    await expect(facts.getByRole("definition").first()).toContainText("Fixture Student");

    await editName.click();
    await expect(name).toHaveValue("Fixture Student");
    const paddedName = ` ${savedName} `;
    await name.fill("");
    await page.keyboard.insertText(paddedName);
    await expect(name).toHaveValue(paddedName);
    await saveName.click();
    await expect(editor).toHaveCount(0);
    await expect(editName).toBeFocused();
    await expect(page.getByRole("status").filter({ hasText: /^Profile saved\.$/ })).toBeVisible();
    await expect(savedNameSummary).toBeVisible();
    await expect(menu).toContainText(savedName);
    await expect(page).toHaveURL(profilePath);

    await changePassword.click();
    const passwordEditor = page.getByRole("dialog", { name: "Change password" });
    const currentPassword = passwordEditor.getByLabel("Current password");
    const nextPassword = passwordEditor.getByLabel("New password", { exact: true });
    const confirmPassword = passwordEditor.getByLabel("Confirm new password");
    await expect(currentPassword).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(nextPassword).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(confirmPassword).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(passwordEditor.getByRole("button", { name: "Save password" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(passwordEditor.getByRole("button", { name: "Cancel" })).toBeFocused();
    // Chromium can briefly move focus into its own toolbar, then returns it to the modal.
    await expect(async () => {
      await page.keyboard.press("Tab");
      await expect(currentPassword).toBeFocused({ timeout: 500 });
    }).toPass();
    await currentPassword.fill(password);
    await nextPassword.fill("Unsubmitted Fixture Password");
    await confirmPassword.fill("Unsubmitted Fixture Password");
    await page.keyboard.press("Escape");
    await expect(passwordEditor).toHaveCount(0);
    await expect(changePassword).toBeFocused();
    await expect(page.getByLabel("Current password")).toHaveCount(0);
    await changePassword.click();
    for (const credential of [currentPassword, nextPassword, confirmPassword]) await expect(credential).toHaveValue("");
    await passwordEditor.getByRole("button", { name: "Cancel" }).click();
    await expect(passwordEditor).toHaveCount(0);
    await expect(changePassword).toBeFocused();
    await page.reload();
    await expect(savedNameSummary).toBeVisible();
    await expect(page.getByLabel("New password", { exact: true })).toHaveCount(0);

    const crossOwner = await student.from("profiles").select("id").eq("id", adminId);
    expect(crossOwner.error).toBeNull();
    expect(crossOwner.data).toEqual([]);

    await page.goto("/student");
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/sign-in$/);
    const otherDevice = await student.rpc("current_access_role");
    expect(otherDevice.error).toBeNull();
    expect(otherDevice.data).toBe("student");

    await page.getByLabel("Email").fill(studentEmail);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/student$/);
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("link", { name: "Profile settings" }).click();
    await expect(savedNameSummary).toBeVisible();

    const revoked = await student.auth.signOut({ scope: "global" });
    expect(revoked.error).toBeNull();
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page).toHaveURL(/\/sign-in$/);
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeFocused();

    await page.getByLabel("Email").fill(studentEmail);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("link", { name: "Profile settings" }).click();
    await expect(page.getByText("Approved", { exact: true })).toBeVisible();
    const newPassword = randomUUID();
    await changePassword.click();
    await currentPassword.fill(password);
    await nextPassword.fill(newPassword);
    await confirmPassword.fill(newPassword);
    await passwordEditor.getByRole("button", { name: "Save password" }).click();
    await expect(passwordEditor).toHaveCount(0);
    await expect(changePassword).toBeFocused();
    await expect(page.getByRole("status").filter({ hasText: "Password changed." })).toBeVisible();
    await expect(page.getByLabel("New password", { exact: true })).toHaveCount(0);

    const changedLogin = await student.auth.signInWithPassword({ email: studentEmail, password: newPassword });
    expect(changedLogin.error).toBeNull();
    const unchangedRole = await student.rpc("current_access_role");
    expect(unchangedRole.error).toBeNull();
    expect(unchangedRole.data).toBe("student");
    const unchangedName = await student.from("profiles").select("full_name").eq("id", studentId).single();
    expect(unchangedName.error).toBeNull();
    expect(unchangedName.data).toEqual({ full_name: savedName });
  } finally {
    const cleanup = await Promise.allSettled(fixtureIds.map((id) => deleteFixtureUser(runId, id)));
    if (cleanup.some((result) => result.status === "rejected")) {
      throw new Error("Could not clean up all run-owned profile fixtures");
    }
  }
});
