import { expect, test } from "@playwright/test";

test("NFR-UX-01 a slow form action keeps its label and size and announces the wait", async ({ page }) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/forgot-password", async (route) => {
    if (route.request().method() === "POST") await gate;
    await route.continue();
  });
  try {
    await page.setViewportSize({ width: 320, height: 760 });
    await page.goto("/forgot-password");
    const main = page.getByRole("main");
    await main.locator("form").evaluate((form: HTMLFormElement) => { form.noValidate = true; });
    await main.getByLabel("Email address").fill("invalid");
    const submit = main.getByRole("button", { name: "Send reset link", exact: true });
    const size = await submit.boundingBox();
    await submit.evaluate((button) => {
      const start = new MutationObserver(() => {
        if (!button.matches(":disabled")) return;
        const spinner = button.querySelector(".action-spinner");
        button.setAttribute("data-test-initial-spinner", String(spinner !== null && getComputedStyle(spinner).visibility === "visible"));
        start.disconnect();
      });
      start.observe(button, { attributes: true, attributeFilter: ["disabled"] });
    });
    await submit.click();
    await expect(submit).toBeDisabled();
    await expect(submit).toHaveAttribute("data-test-initial-spinner", "false");
    await expect(submit.locator(".action-spinner")).toBeVisible();
    await expect(main.locator('[aria-live="polite"]').filter({ hasText: /^Sending reset link$/ })).toHaveCount(1);
    const pendingSize = await submit.boundingBox();
    expect(pendingSize?.width).toBe(size?.width);
    expect(pendingSize?.height).toBe(size?.height);
    release();
    await expect(submit).toBeEnabled();
    await expect(submit.locator(".action-spinner")).toBeHidden();
  } finally {
    release();
  }
});

test("NFR-UX-01 a second navigation clears the first transition's favicon", async ({ page }) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route((url) => url.pathname === "/register", async (route) => {
    if (route.request().headers().rsc === "1") await gate;
    await route.continue();
  });
  try {
    await page.goto("/sign-in");
    const tabIcon = page.locator('link[rel="icon"]');
    await page.getByRole("link", { name: "Register", exact: true }).click();
    await expect(tabIcon).toHaveAttribute("href", /^data:image\//);
    await page.getByRole("link", { name: "Forgot password?", exact: true }).click();
    await expect(page).toHaveURL("/forgot-password");
    await expect(tabIcon).toHaveAttribute("href", "/favicon.ico");
  } finally {
    release();
  }
});

test("NFR-UX-01 slow direct navigation restores the normal favicon on arrival", async ({ page }) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route((url) => url.pathname === "/register", async (route) => {
    if (route.request().headers().rsc === "1") await gate;
    await route.continue();
  });
  try {
    await page.goto("/sign-in");
    const tabIcon = page.locator('link[rel="icon"]');
    await page.getByRole("link", { name: "Register", exact: true }).click();
    await expect(tabIcon).toHaveAttribute("href", /^data:image\//);
    release();
    await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
    await expect(tabIcon).toHaveAttribute("href", "/favicon.ico");
  } finally {
    release();
  }
});
