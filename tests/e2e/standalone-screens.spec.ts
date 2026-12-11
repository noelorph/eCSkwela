import { expect, test } from "@playwright/test";
import { expectAccessiblePage, expectControlAtDoubleZoom } from "../support/accessibility";

test.describe("Email link prompts", () => {
  test.use({ javaScriptEnabled: false });

  for (const [path, type, title, description, action] of [
    ["/auth/confirm", "signup", "Confirm your email", "Confirm this email address for your eCSkwela application.", "Confirm email"],
    ["/auth/recovery", "recovery", "Reset your password", "Continue to choose a new password for your eCSkwela account.", "Continue to reset password"],
  ]) {
    test(`FR-AUTH-01/05 ${title} works without scripts or subresources`, async ({ page }) => {
      const subresources: string[] = [];
      page.on("request", (request) => {
        if (!request.isNavigationRequest()) subresources.push(request.resourceType());
      });
      await page.setViewportSize({ width: 320, height: 700 });
      await page.goto(`${path}?type=${type}&token_hash=${"0".repeat(56)}`);
      await expect(page.getByRole("banner")).toContainText("eCSkwela");
      const main = page.getByRole("main");
      await expect(main.getByRole("heading", { name: title, level: 1 })).toBeVisible();
      await expect(main.getByText(description)).toBeVisible();
      const button = main.getByRole("button", { name: action, exact: true });
      await page.keyboard.press("Tab");
      await expect(button).toBeFocused();
      await expect(button).toHaveCSS("outline-style", "solid");
      expect(await button.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      expect(subresources).toEqual([]);
    });
  }
});

test("NFR-UX-01 a missing page offers a keyboard-accessible return to sign-in", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const response = await page.goto("/unknown-standalone-screen");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "404", level: 1 })).toBeFocused();
  const link = page.getByRole("link", { name: "Return to sign-in" });
  await page.keyboard.press("Tab");
  await expect(link).toBeFocused();
  await expectAccessiblePage(page);
  await expectControlAtDoubleZoom(page, link);
  await link.press("Enter");
  await expect(page.getByRole("heading", { name: "Sign in", level: 1 })).toBeVisible();
});

test("NFR-UX-01 a global error lets the user retry the current page", async ({ page }) => {
  // Fail a real page effect once so the production error boundary handles it.
  await page.addInitScript(() => {
    const focus = HTMLHeadingElement.prototype.focus;
    HTMLHeadingElement.prototype.focus = function (options?: FocusOptions) {
      if (this.textContent === "Sign in" && !sessionStorage.getItem("page-failed")) {
        sessionStorage.setItem("page-failed", "1");
        throw new Error("Controlled page failure");
      }
      focus.call(this, options);
    };
  });
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { name: "This page couldn’t load", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Theme: Light" }).click();
  await expect(page.getByRole("button", { name: "Theme: Dark" })).toBeVisible();
  const retry = page.getByRole("button", { name: "Try again", exact: true });
  await expect(retry).toBeVisible();
  await expectAccessiblePage(page);
  await expectControlAtDoubleZoom(page, retry);
  await retry.click();
  await expect(page.getByRole("heading", { name: "Sign in", level: 1 })).toBeFocused();
});

test.describe("Static server error", () => {
  test.use({ javaScriptEnabled: false });

  test("NFR-UX-01 the production 500 document retries the original address without scripts", async ({ page, request }) => {
    const path = "/sign-in?from=error-test";
    const response = await request.get("/_global-error");
    expect(response.status()).toBe(500);
    await page.route(`**${path}`, (route) => route.fulfill({ response }), { times: 1 });
    expect((await page.goto(path))?.status()).toBe(500);
    await expect(page.getByRole("banner")).toContainText("eCSkwela");
    await page.getByRole("link", { name: "Try again" }).click();
    await expect(page).toHaveURL(/\/sign-in\?from=error-test$/);
    await expect(page.getByRole("heading", { name: "Sign in", level: 1 })).toBeVisible();
  });
});
