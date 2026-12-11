import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { expectAccessiblePage, expectControlAtDoubleZoom } from "../support/accessibility";
import { submitAndCheckPending } from "../support/pending-request";
import { withProviderCondition } from "../support/provider-failure";

const publicForms = [
  { id: "E01", path: "/register", title: "Create your account", field: "Full name", submit: "Create account" },
  { id: "E02", path: "/confirm-email", title: "Check your email", field: "Email address", submit: "Resend confirmation email" },
  { id: "E03", path: "/sign-in", title: "Sign in", field: "Email address", submit: "Sign in" },
  { id: "E05", path: "/forgot-password", title: "Reset your password", field: "Email address", submit: "Send reset link" },
];

for (const { id, path, title, field, submit } of publicForms) {
  test(`NFR-UX-01 ${id} preserves blank and partially filled forms at a narrow width`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto(path);
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1, name: title })).toBeVisible();
    const input = main.getByLabel(field, { exact: true });
    const action = main.getByRole("button", { name: submit, exact: true });
    await expect(input).toHaveValue("");
    await expect(action).toBeInViewport();
    const longValue = field === "Email address"
      ? `${"a".repeat(63)}@${"b".repeat(63)}.example`
      : "Long applicant name ".repeat(7).trim();
    await input.fill(longValue);
    await expect(input).toHaveValue(longValue);
    await expect(action).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
}

for (const scenario of [{ id: "E03", query: "" }, { id: "E12", query: "?session=expired" }]) {
  test(`FR-AUTH-04 ${scenario.id} keeps the context while sign-in is pending and announces rejection`, async ({ page }) => {
    await page.goto(`/sign-in${scenario.query}`);
    const email = `unknown-${randomUUID()}@example.com`;
    await page.getByLabel("Email address", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(randomUUID());
    const main = page.getByRole("main");
    const signIn = main.getByRole("button", { name: "Sign in", exact: true });
    await submitAndCheckPending(page, signIn, "Signing in", async () => {
      await expect(main.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();
      if (scenario.query) await expect(page.getByRole("status").filter({ hasText: /^Your session expired\. Sign in again\.$/ })).toBeVisible();
    });
    await expect(page.getByRole("alert").filter({ hasText: /^Sign-in failed\. Check your email and password\.$/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Dismiss notification" })).toBeVisible();
    await expect(page.getByLabel("Email address", { exact: true })).toHaveValue(email);
    await expect(page.getByLabel("Password", { exact: true })).toHaveValue("");
    await expect(signIn).toBeEnabled();
  });
}

test("NFR-UX-01 E03 retains the email and clears the password when returning from recovery", async ({ page }) => {
  await page.goto("/sign-in");
  const main = page.getByRole("main");
  const title = main.getByRole("heading", { level: 1, name: "Sign in", exact: true });
  const email = main.getByRole("textbox", { name: "Email address", exact: true });
  const password = main.getByLabel("Password", { exact: true });
  const address = "returning-student@example.com";
  await expect(title).toBeFocused();
  await email.fill(address);
  await password.fill("synthetic-password-for-navigation");
  await expect(password).toHaveValue("synthetic-password-for-navigation");

  await page.keyboard.press("Tab");
  await expect(main.getByRole("button", { name: "Sign in", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(main.getByRole("link", { name: "Forgot password?", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/forgot-password$/);
  await expect(main.getByRole("heading", { level: 1, name: "Reset your password" })).toBeFocused();
  const hiddenPassword = page.getByLabel("Password", { exact: true });
  await expect(hiddenPassword).toHaveCount(1);
  await expect(hiddenPassword).toBeHidden();
  await expect(hiddenPassword).toHaveValue("");
  await page.goBack();

  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(title).toBeFocused();
  await expect(email).toHaveValue(address);
  await expect(password).toHaveValue("");
  await page.keyboard.press("Tab");
  await expect(email).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(password).toBeFocused();
  await expect(password).toHaveCSS("outline-style", "solid");
  await expect(main.getByRole("button", { name: "Sign in", exact: true })).toBeEnabled();
});

test("FR-AUTH-05 E07 exposes accessible recovery instructions when no reset session exists", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/reset-password");
  await expect(page).toHaveURL(/\/reset-password\/invalid$/);
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1, name: "This password reset link cannot be used" })).toBeVisible();
  await expect(main.getByLabel("New password")).toHaveCount(0);
  const retry = main.getByRole("button", { name: "Request a new link" });
  await expect(retry).toBeInViewport();
  await expectAccessiblePage(page);
  await submitAndCheckPending(page, retry, "Requesting a new link", async () => {
    await expect(main.getByText("It may be invalid or expired. Request a new link to continue.")).toBeVisible();
  });
  await expect(page).toHaveURL(/\/forgot-password$/);
});

test("NFR-UX-01 E22 has one main landmark and one leading page heading", async ({ page }) => {
  for (const { path, title } of publicForms) {
    await page.goto(path);
    await expect(page.getByRole("main")).toHaveCount(1);
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toHaveCount(1);
    await expect(page.getByRole("main").getByRole("heading").first()).toHaveText(title);
  }
});

type PublicFailureCase = {
  id: string;
  path: string;
  idle: string;
  pending: string;
  message: string;
};
const publicFailures: PublicFailureCase[] = [
  {
    id: "E01", path: "/register", idle: "Create account", pending: "Creating account",
    message: "Check your name, email, password, and requested role.",
  },
  {
    id: "E02", path: "/confirm-email", idle: "Resend confirmation email", pending: "Resending confirmation email",
    message: "Enter a valid email address.",
  },
  {
    id: "E05", path: "/forgot-password", idle: "Send reset link", pending: "Sending reset link",
    message: "Enter a valid email address.",
  },
];

for (const scenario of publicFailures) {
  test(`NFR-UX-01 ${scenario.id} preserves the form on a bounded pending request and announces a server validation error`, async ({ page }) => {
    const matches = (url: URL) => url.pathname === scenario.path;
    let release = () => {};
    const gate = new Promise<void>((resolve) => { release = resolve; });
    await page.route(matches, async (route) => {
      if (route.request().method() === "POST") await gate;
      await route.continue();
    });

    try {
      await page.setViewportSize({ width: 320, height: 760 });
      await page.goto(scenario.path);
      const main = page.getByRole("main");
      const title = main.getByRole("heading", { level: 1 });
      const email = main.getByLabel("Email address", { exact: true });
      const form = main.locator("form");
      await form.evaluate((element: HTMLFormElement) => { element.noValidate = true; });
      await email.fill("not-an-email");
      const button = main.getByRole("button", { name: scenario.idle, exact: true });
      await button.click();
      await expect(button).toBeDisabled();
      await expect(button.locator(".action-spinner")).toBeVisible();
      await expect(main.locator('[aria-live="polite"]').and(main.getByText(scenario.pending, { exact: true }))).toHaveCount(1);
      await expect(title).toBeVisible();
      await expect(email).toBeVisible();
      release();
      await expect(main.getByText(scenario.message, { exact: true })).toBeVisible();
      await expect(main.getByRole("button", { name: scenario.idle, exact: true })).toBeEnabled();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
        .toBe(true);
      await expectAccessiblePage(page);
      await expect(email).toHaveValue("not-an-email");
      await expect(email).toHaveAccessibleDescription("Enter a valid email address.");
      await expect(main.getByRole("alert")).toBeFocused();
      await main.getByRole("list", { name: "Fields to review" }).getByRole("link", { name: "Email address" }).press("Enter");
      await expect(email).toBeFocused();
    } finally {
      release();
    }
  });
}

const noticeCases = [
  {
    id: "E07", path: "/reset-password/invalid",
    title: "This password reset link cannot be used",
    content: "It may be invalid or expired. Request a new link to continue.",
    allowedAction: "Request a new link", actionRole: "button",
  },
  {
    id: "E13", path: "/mfa/challenge",
    title: "This account cannot access approved features",
    content: "Use one of the available account actions below.",
    allowedAction: "Request password reset", actionRole: "link",
  },
] as const;

for (const notice of noticeCases) {
  test(`NFR-UX-01 ${notice.id} preserves the safe notice and recovery action under zoom`, async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(notice.path);
    await page.addStyleTag({ content: "html { zoom: 2; }" });
    const main = page.getByRole("main");
    const title = main.getByRole("heading", { level: 1, name: notice.title });
    await expect(title).toBeVisible();
    await expect(main.getByText(notice.content, { exact: false })).toBeVisible();
    const action = main.getByRole(notice.actionRole, { name: notice.allowedAction, exact: true });
    await action.scrollIntoViewIfNeeded();
    await expect(action).toBeInViewport({ ratio: 1 });
    await expect(main.locator('input[type="password"]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
      .toBe(true);
    await expectAccessiblePage(page);
  });
}

test("NFR-UX-01 E12 keeps expiry guidance and a fresh sign-in action reachable", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/sign-in?session=expired");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Sign in", level: 1 })).toBeFocused();
  await expect(page.getByRole("status").filter({ hasText: /^Your session expired\. Sign in again\.$/ })).toBeVisible();
  await expect(main.getByLabel("Email address", { exact: true })).toHaveValue("");
  await expect(main.getByLabel("Password", { exact: true })).toHaveValue("");
  await expectControlAtDoubleZoom(page, main.getByRole("button", { name: "Sign in", exact: true }));
  await expectAccessiblePage(page);
});

test("FR-AUTH-06 gives a signed-out visitor a direct path from restricted access to sign-in", async ({ page }) => {
  await page.goto("/restricted");
  await page.getByRole("main").getByRole("link", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("FR-AUTH-01 E02 keeps neutral resend feedback and a browser cooldown after a provider failure", async ({ page }) => {
  await page.goto("/confirm-email");
  const input = page.getByLabel("Email address", { exact: true });
  const email = `confirmation-${randomUUID()}@example.com`;
  const resend = page.getByRole("button", { name: "Resend confirmation email", exact: true });
  await input.fill(email);
  await withProviderCondition("resend", async () => {
    await resend.click();
    const message = "Check your inbox and spam folder for a confirmation email. If it does not arrive, try again when resend is available.";
    await expect(page.getByRole("status").filter({ hasText: message })).toHaveText(message);
    await expect(input).toHaveValue(email);
    await expect(resend).toBeDisabled();
  });
  await page.reload();
  await expect(page.getByText(/^Available in [1-9]\d* seconds?\.$/)).toBeVisible();
  await expect(resend).toBeDisabled();
});
