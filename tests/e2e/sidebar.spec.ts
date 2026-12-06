import { randomUUID } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../../src/infrastructure/supabase/database.types";
import { expectAccessiblePage } from "../support/accessibility";
import { authenticatorCode } from "../support/authenticator-code";
import {
  assertHostedTestConfiguration,
  createFixtureRunId,
  createFixtureUser,
  deleteFixtureUser,
  provisionFixtureAdministrator,
} from "../support/hosted-project";

test.use({ reducedMotion: "reduce", trace: "off", screenshot: "off", video: "off" });

const DESKTOP_VIEWPORT = { width: 1280, height: 900 };

function pinButton(page: Page): Locator {
  return page.getByRole("button", { name: "Pin sidebar open", exact: true });
}

async function signIn(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

async function expectBrand(scope: Page | Locator, role: string, control: Locator): Promise<void> {
  const brand = scope.getByRole("link", { name: `eCSkwela ${role}`, exact: true });
  const name = brand.getByText("eCSkwela", { exact: true });
  const roleLabel = brand.getByText(role, { exact: true });
  await expect(brand).toBeVisible();
  await expect(control).toBeVisible();
  expect(await roleLabel.evaluate((label) => label.scrollWidth <= label.clientWidth)).toBe(true);
  expect(await name.evaluate((label) => label.scrollWidth <= label.clientWidth)).toBe(true);
  const [nameBounds, roleBounds, controlBounds] = await Promise.all([
    name.boundingBox(), roleLabel.boundingBox(), control.boundingBox(),
  ]);
  expect(nameBounds?.y ?? Infinity).toBeLessThan(roleBounds?.y ?? 0);
  expect((roleBounds?.x ?? Infinity) + (roleBounds?.width ?? 0)).toBeLessThanOrEqual(controlBounds?.x ?? 0);
}

async function checkResponsiveNavigation(page: Page, role: string): Promise<void> {
  const open = page.getByRole("button", { name: "Open navigation", exact: true });
  const drawer = page.getByRole("dialog", { name: `${role} navigation`, exact: true });
  const close = drawer.getByRole("button", { name: "Close navigation", exact: true });
  for (const width of [320, 390, 767]) {
    await page.setViewportSize({ width, height: 760 });
    await expect(pinButton(page)).toBeHidden();
    await open.press("Enter");
    await expect(drawer).toBeVisible();
    await expect(close).toBeFocused();
    await expectBrand(drawer, role, close);
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(open).toBeFocused();
  }

  await page.setViewportSize({ width: 640, height: 900 });
  const zoom = await page.addStyleTag({ content: "html { zoom: 2; }" });
  try {
    await open.press("Enter");
    await expectBrand(drawer, role, close);
    await expect(close).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
      .toBe(true);
  } finally {
    await zoom.evaluate((style) => style.parentNode?.removeChild(style));
  }

  await page.setViewportSize({ width: 768, height: 760 });
  await expect(drawer).toBeHidden();
  await expect(open).toBeHidden();
  await expect(pinButton(page)).toBeFocused();
  await expectBrand(page, role, pinButton(page));
  await page.setViewportSize(DESKTOP_VIEWPORT);
  await expectBrand(page, role, pinButton(page));
}

test("NFR-UX-01 NFR-UX-02 the shared sidebar reflows, peeks, and preserves its explicit setting", async ({ page }) => {
  test.setTimeout(180_000);
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const runId = createFixtureRunId();
  const password = randomUUID();
  const adminEmail = `${runId}-sidebar-admin@example.com`;
  const fixtureIds: string[] = [];
  const clients = { auth: { persistSession: false, autoRefreshToken: false } };
  const administrator = createClient<Database>(origin, publishableKey, clients);

  async function approveFixture(role: "student" | "professor"): Promise<string> {
    const email = `${runId}-sidebar-${role}@example.com`;
    fixtureIds.push(await createFixtureUser(runId, email, password, {
      full_name: `Sidebar Fixture ${role}`,
      requested_role: role,
    }));
    const applicant = createClient<Database>(origin, publishableKey, clients);
    const signedIn = await applicant.auth.signInWithPassword({ email, password });
    expect(signedIn.error).toBeNull();
    const application = await applicant.from("account_applications").select("id").single();
    if (application.error) throw new Error("Could not read the sidebar fixture application.");
    const decision = await administrator.rpc("review_application_decision", {
      application_id: application.data.id,
      decision: "approved",
      decision_reason: runId,
    });
    expect(decision.error).toBeNull();
    return email;
  }

  const pin = pinButton(page);
  const main = page.getByRole("main");
  const account = page.getByRole("button", { name: /Account menu/ });
  const studentNav = page.getByRole("navigation", { name: "Student", exact: true });
  const studentHome = studentNav.getByRole("link", { name: "Home", exact: true });
  const courses = studentNav.getByRole("link", { name: "Courses", exact: true });

  async function signOut(): Promise<void> {
    await account.click();
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page).toHaveURL(/\/sign-in$/);
  }

  try {
    const adminId = await createFixtureUser(runId, adminEmail, password);
    fixtureIds.push(adminId);
    const factor = await provisionFixtureAdministrator(runId, adminId, adminEmail, password);
    const signedIn = await administrator.auth.signInWithPassword({ email: adminEmail, password });
    expect(signedIn.error).toBeNull();
    const verification = await administrator.auth.mfa.challengeAndVerify({
      factorId: factor.factorId,
      code: authenticatorCode(factor.secret),
    });
    expect(verification.error).toBeNull();
    const studentEmail = await approveFixture("student");
    const professorEmail = await approveFixture("professor");

    await test.step("Reflow the Student heading and drawer through the mobile breakpoint", async () => {
      await page.setViewportSize(DESKTOP_VIEWPORT);
      await signIn(page, studentEmail, password);
      await expect(page).toHaveURL(/\/student$/);
      await expect(pin).toHaveAttribute("aria-pressed", "true");
      await expect(studentHome).toHaveAttribute("aria-current", "page");
      await checkResponsiveNavigation(page, "Student");
    });

    await test.step("Peek after 300 ms and keep the main area and the selected link in place", async () => {
      const banner = page.getByRole("banner").filter({ has: pin });
      const expanded = await main.boundingBox();
      await pin.click();
      await expect(pin).toHaveAttribute("aria-pressed", "false");
      const collapsed = await main.boundingBox();
      const linkTop = (await courses.boundingBox())?.y;
      const pinBounds = await pin.boundingBox();
      const homeBounds = await studentHome.boundingBox();
      if (!pinBounds || !homeBounds) throw new Error("The collapsed rail controls must be visible");
      const navigationGap = homeBounds.y - (pinBounds.y + pinBounds.height);
      expect(navigationGap).toBeGreaterThanOrEqual(0);
      expect(navigationGap).toBeLessThanOrEqual(12);
      expect(collapsed?.width ?? 0).toBeGreaterThan(expanded?.width ?? Infinity);
      expect(collapsed?.x).toBe(68);
      expect(expanded?.x).toBe(240);

      const clockTime = Date.now();
      await page.clock.install({ time: clockTime });
      await page.clock.pauseAt(clockTime + 2_000);
      try {
        await page.mouse.move(30, 170);
        await page.clock.runFor(299);
        expect((await banner.boundingBox())?.width).toBe(68);
        await page.mouse.move(600, 170);
        await page.clock.runFor(1);
        expect((await banner.boundingBox())?.width).toBe(68);
        await page.mouse.move(30, 170);
        await page.clock.runFor(299);
        expect((await banner.boundingBox())?.width).toBe(68);
        await page.clock.runFor(1);
        await expect.poll(async () => (await banner.boundingBox())?.width).toBe(240);
        expect(await main.boundingBox()).toEqual(collapsed);
        expect(await pin.boundingBox()).toEqual(pinBounds);
        expect((await courses.boundingBox())?.y).toBe(linkTop);
        await page.mouse.move(100, 170);
        await page.clock.runFor(300);
        expect((await banner.boundingBox())?.width).toBe(240);
        await page.mouse.move(600, 300);
        await expect.poll(async () => (await banner.boundingBox())?.width).toBe(68);
      } finally {
        await page.clock.resume();
      }

      await page.keyboard.press("Tab");
      await expect(studentHome).toBeFocused();
      await expect(studentHome).toHaveCSS("outline-style", "solid");
      await expect.poll(async () => (await banner.boundingBox())?.width).toBe(240);
      await page.mouse.move(100, 170);
      await page.mouse.move(600, 170);
      expect((await banner.boundingBox())?.width).toBe(240);
      await page.keyboard.press("Escape");
      await expect(studentHome).toBeFocused();
      await expect.poll(async () => (await banner.boundingBox())?.width).toBe(68);
      await page.keyboard.press("Tab");
      await expect(courses).toBeFocused();
      await expect.poll(async () => (await banner.boundingBox())?.width).toBe(240);
      await page.keyboard.press("Escape");
      await courses.click({ position: { x: 18, y: 20 } });
      await expect(page).toHaveURL(/\/student\/courses$/);
      await expect(courses).toHaveAttribute("aria-current", "page");
      await expect(pin).toHaveAttribute("aria-pressed", "false");
    });

    await test.step("Keep account actions and the stored collapse setting across resize, reload, and Profile Settings", async () => {
      const hydrationScripts = /\/_next\/static\/.*\.js(?:\?|$)/;
      await page.route(hydrationScripts, (route) => route.abort());
      try {
        await page.reload();
        await expect.poll(async () => (await main.boundingBox())?.x).toBe(68);
      } finally {
        await page.unroute(hydrationScripts);
      }
      await page.reload();
      await expect(pin).toHaveAttribute("aria-pressed", "false");
      await expect.poll(async () => (await main.boundingBox())?.x).toBe(68);
      await page.setViewportSize({ width: 390, height: 760 });
      await expect(pin).toBeHidden();
      await page.setViewportSize(DESKTOP_VIEWPORT);
      await expect(pin).toHaveAttribute("aria-pressed", "false");

      await account.click();
      await expect(page.getByRole("button", { name: "Sign out", exact: true })).toBeVisible();
      const profile = page.getByRole("link", { name: "Profile settings", exact: true });
      const banner = page.getByRole("banner").filter({ has: pin });
      const scrollSidebar = () => banner.evaluate((sidebar) => {
        sidebar.scrollTop = sidebar.scrollHeight;
        return sidebar.scrollTop;
      });
      expect(await scrollSidebar()).toBe(0);
      await page.keyboard.press("Tab");
      await expect(profile).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(account).toBeFocused();
      await expect(account).toHaveAttribute("aria-expanded", "false");
      await expect.poll(async () => (await banner.boundingBox())?.width).toBe(68);
      expect(await scrollSidebar()).toBe(0);
      await account.click();
      await profile.click();
      await expect(page).toHaveURL(/\/student\/settings\/profile$/);
      await page.goto("/settings/profile");
      await expect(page.getByRole("heading", { name: "Profile settings", exact: true })).toBeVisible();
      await expect(pin).toHaveAttribute("aria-pressed", "false");
      await pin.click();
      await expect(pin).toHaveAttribute("aria-pressed", "true");
      await page.reload();
      await expect(pin).toHaveAttribute("aria-pressed", "true");
      await checkResponsiveNavigation(page, "Student");
      await page.setViewportSize({ width: 320, height: 760 });
      await expectAccessiblePage(page);
    });

    await test.step("Fit full Professor and Administrator headings at the same viewport widths", async () => {
      await signOut();
      await signIn(page, professorEmail, password);
      await expect(page).toHaveURL(/\/professor$/);
      await checkResponsiveNavigation(page, "Professor");
      await signOut();
      await signIn(page, adminEmail, password);
      await expect(page).toHaveURL(/\/mfa\/challenge$/);
      await page.getByLabel("Authenticator code").fill(authenticatorCode(factor.secret));
      await page.getByRole("button", { name: "Verify code", exact: true }).click();
      await expect(page).toHaveURL(/\/admin$/);
      await checkResponsiveNavigation(page, "Administrator");
    });
  } finally {
    const cleanup = await Promise.allSettled(fixtureIds.map((id) => deleteFixtureUser(runId, id)));
    const failures = cleanup.filter((item) => item.status === "rejected");
    if (failures.length) throw new AggregateError(failures.map((failure) => failure.reason), "Sidebar fixture cleanup failed");
  }
});
