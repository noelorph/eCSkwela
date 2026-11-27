import { expect, test } from "@playwright/test";

test("FR-AUTH-01 and FR-AUTH-04 reach registration from the public entry point", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL("/sign-in");
  await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Register", exact: true }).click();
  await expect(page).toHaveURL("/register");
  await expect(page.getByRole("heading", { name: "Create your account", exact: true })).toBeVisible();
});

test("NFR-SEC-01 redirects an anonymous student visit to restricted access", async ({ page }) => {
  await page.goto("/student");
  await expect(page).toHaveURL("/restricted");
  await expect(page.getByRole("heading", { name: "This account cannot access approved features" })).toBeVisible();
});
