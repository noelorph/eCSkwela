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

for (const route of ["/sign-in", "/register"]) {
  test(`NFR-UX-01 toggles password visibility with the keyboard on ${route}`, async ({ page }) => {
    await page.goto(route);
    const password = page.getByLabel("Password", { exact: true });
    await expect(password).toHaveAttribute("type", "password");
    await password.fill("example-password");
    await password.press("Tab");

    const show = page.getByRole("button", { name: "Show password", exact: true });
    await expect(show).toBeFocused();
    await show.press("Space");
    await expect(password).toHaveAttribute("type", "text");
    await expect(password).toHaveValue("example-password");

    const hide = page.getByRole("button", { name: "Hide password", exact: true });
    await expect(hide).toBeFocused();
    await hide.press("Enter");
    await expect(password).toHaveAttribute("type", "password");
    await expect(password).toHaveValue("example-password");
    await expect(page).toHaveURL(route);
  });
}
