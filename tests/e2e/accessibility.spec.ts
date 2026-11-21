import { expect, test } from "@playwright/test";
import { expectAccessiblePage } from "../support/accessibility";

const publicScreens = [
  { path: "/register", heading: "Create your account", firstField: "Full name", action: "Create account" },
  { path: "/sign-in", heading: "Sign in", firstField: "Email address", action: "Sign in" },
  { path: "/forgot-password", heading: "Reset your password", firstField: "Email address", action: "Send reset link" },
  { path: "/confirm-email", heading: "Check your email", firstField: "Email address", action: "Resend confirmation email" },
];

for (const screen of publicScreens) {
  test(`NFR-UX-01 ${screen.heading} supports keyboard focus and 320px reflow`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(screen.path);
    const input = page.getByLabel(screen.firstField, { exact: true });
    await expect(input).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: screen.heading })).toBeFocused();
    await expect(page).toHaveTitle(`${screen.heading} | eCSkwela`);
    await page.keyboard.press("Tab");
    await expect(input).toBeFocused();
    await expect(input).toHaveCSS("outline-style", "solid");
    expect(await page.locator("body").evaluate((body) => body.scrollWidth <= innerWidth)).toBe(true);

    await expectAccessiblePage(page);
  });

  test(`NFR-UX-01 ${screen.heading} keeps its action usable at 200% content zoom`, async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 900 });
    await page.goto(screen.path);
    await page.addStyleTag({ content: "html { zoom: 2; }" });

    const main = page.getByRole("main");
    const action = main.getByRole("button", { name: screen.action, exact: true });
    await expect(main.getByRole("heading", { level: 1, name: screen.heading })).toBeVisible();
    await action.scrollIntoViewIfNeeded();
    await expect(action).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
      .toBe(true);
  });
}

test("NFR-UX-01 E22 opens the application at the accessible sign-in surface", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole("main").getByRole("heading", { name: "Sign in", level: 1 })).toBeFocused();
  await expect(page).toHaveTitle("Sign in | eCSkwela");
});
