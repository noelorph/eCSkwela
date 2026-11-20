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

test("FR-ROLE-04 saves an approved student's profile and denies a revoked session", async ({ page }) => {
  test.setTimeout(90_000);
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const runId = createFixtureRunId();
  const password = randomUUID();
  const adminEmail = `${runId}-admin@example.com`;
  const studentEmail = `${runId}-student@example.com`;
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
      await expect(page.getByRole("button", { name: "Refreshing status…" })).toBeDisabled();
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
    await expect(page.getByLabel("Full name")).toHaveValue("Fixture Student");
    await expect(page.getByRole("definition").filter({ hasText: studentEmail })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await expectAccessiblePage(page);
    await page.getByLabel("Full name").fill("   ");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByLabel("Full name")).toHaveAccessibleDescription("Enter your full name.");
    await expect(page.getByLabel("Full name")).toHaveValue("   ");
    await page.getByLabel("Full name").fill("Unsaved Fixture Student");
    await expect(page.getByText("You have unsaved name changes.")).toBeVisible();
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Discard changes" }).click();
    await expect(page.getByLabel("Full name")).toHaveValue("Fixture Student");
    await page.getByLabel("Full name").fill("Updated Fixture Student");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("status")).toHaveText("Profile saved.");
    await page.getByLabel("New password", { exact: true }).fill("Unsubmitted Fixture Password");
    await page.reload();
    await expect(page.getByLabel("Full name")).toHaveValue("Updated Fixture Student");
    await expect(page.getByLabel("New password", { exact: true })).toHaveValue("");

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
    await expect(page.getByLabel("Full name")).toHaveValue("Updated Fixture Student");

    const revoked = await student.auth.signOut({ scope: "global" });
    expect(revoked.error).toBeNull();
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page.getByRole("banner").getByRole("alert"))
      .toHaveText("We could not confirm sign-out. You are still signed in. Try again.");
    await expect(page.getByRole("button", { name: "Retry sign-out" })).toBeEnabled();
    await expect(page).toHaveURL(/\/settings\/profile$/);
    await page.reload();
    await expect(page).toHaveURL(/\/sign-in\?session=expired$/);
    await expect(page.getByRole("main").getByRole("status")).toHaveText("Your session expired. Sign in again.");
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeFocused();

    await page.getByLabel("Email").fill(studentEmail);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("link", { name: "Profile settings" }).click();
    await expect(page.getByText("Approved", { exact: true })).toBeVisible();
    const newPassword = randomUUID();
    await page.getByLabel("Current password").fill(password);
    await page.getByLabel("New password", { exact: true }).fill(newPassword);
    await page.getByLabel("Confirm new password").fill(newPassword);
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Password changed." })).toBeVisible();
    await expect(page.getByLabel("New password", { exact: true })).toHaveValue("");

    const changedLogin = await student.auth.signInWithPassword({ email: studentEmail, password: newPassword });
    expect(changedLogin.error).toBeNull();
    const unchangedRole = await student.rpc("current_access_role");
    expect(unchangedRole.error).toBeNull();
    expect(unchangedRole.data).toBe("student");
    const unchangedName = await student.from("profiles").select("full_name").eq("id", studentId).single();
    expect(unchangedName.error).toBeNull();
    expect(unchangedName.data).toEqual({ full_name: "Updated Fixture Student" });
  } finally {
    const cleanup = await Promise.allSettled(fixtureIds.map((id) => deleteFixtureUser(runId, id)));
    if (cleanup.some((result) => result.status === "rejected")) {
      throw new Error("Could not clean up all run-owned profile fixtures");
    }
  }
});
