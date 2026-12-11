import { chromium, expect, test } from "@playwright/test";

import { expectAccessiblePage } from "../../support/accessibility";

test.use({ colorScheme: "dark" });

test("NFR-UX-01 theme defaults to light, syncs both ways and survives reload", async ({ page, context }) => {
  await page.goto("/sign-in");
  const email = page.getByLabel("Email");
  await email.fill("learner@example.com");
  await email.focus();
  const prompt = await context.newPage();
  await prompt.goto("/auth/confirm?type=signup&token_hash=" + "0".repeat(56));
  const light = { name: "Theme: Light", exact: true };
  const dark = { name: "Theme: Dark", exact: true };
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
  await expectAccessiblePage(page);
  await prompt.getByRole("button", light).press("Enter");
  await expect(page.getByRole("button", dark)).toBeVisible();
  await expect(email).toBeFocused();
  await expect(email).toHaveValue("learner@example.com");
  await expectAccessiblePage(prompt);
  await page.reload();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await page.getByRole("button", dark).click();
  await expect(prompt.getByRole("button", light)).toBeVisible();
  await expect(prompt.locator("html")).toHaveCSS("color-scheme", "light");
});

test("NFR-UX-01 a restarted browser paints the saved palette before hydration", async ({ baseURL }, testInfo) => {
  const profile = testInfo.outputPath("theme-profile");
  const first = await chromium.launchPersistentContext(profile, { baseURL });
  try {
    const page = await first.newPage();
    await page.goto("/sign-in");
    await page.getByRole("button", { name: "Theme: Light" }).click();
  } finally {
    await first.close();
  }

  const restarted = await chromium.launchPersistentContext(profile, { baseURL, colorScheme: "light" });
  try {
    const page = await restarted.newPage();
    await page.route("**/_next/**/*.js", (route) => route.abort());
    await page.goto("/sign-in");
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Theme: Dark" })).toBeVisible();
    await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  } finally {
    await restarted.close();
  }
});
