import { expect, test } from "@playwright/test";

test("NFR-UX-01 a repeated sign-in failure can be dismissed with the keyboard without moving focus on arrival", async ({ page }) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/sign-in", async (route) => {
    if (route.request().method() === "POST") await gate;
    await route.continue();
  });

  try {
    await page.setViewportSize({ width: 320, height: 760 });
    await page.clock.install();
    await page.goto("/sign-in");
    const email = page.getByLabel("Email address");
    const password = page.getByLabel("Password", { exact: true });
    const submit = page.getByRole("button", { name: "Sign in", exact: true });
    const dismiss = page.getByRole("button", { name: "Dismiss notification" });
    const failure = page.getByRole("alert").filter({ hasText: "Sign-in is temporarily unavailable" });

    await email.fill("student@example.com");
    await password.fill("a-test-password");
    await submit.click();
    await expect(submit).toBeDisabled();
    await email.focus();
    release();

    await expect(failure).toHaveCount(1);
    await expect(email).toBeFocused();
    await expect(dismiss).toBeInViewport();
    await dismiss.focus();
    await page.clock.fastForward(9_000);
    await expect(dismiss).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(failure).toHaveCount(0);
    await expect(dismiss).toHaveCount(0);
    await expect(email).toBeFocused();

    await password.fill("a-test-password");
    await submit.click();
    await expect(dismiss).toBeVisible();
    await email.hover();
    await page.clock.fastForward(8_100);
    await expect(dismiss).toHaveCount(0);
  } finally {
    release();
  }
});

test("NFR-UX-01 an informational toast pauses on pointer hover and expires after five active seconds", async ({ page }) => {
  await page.clock.install();
  await page.goto("/forgot-password");
  const email = page.getByLabel("Email address");
  const send = page.getByRole("button", { name: "Send reset link", exact: true });
  const notice = page.getByRole("status").filter({ hasText: "Check your inbox and spam folder" });
  await email.fill("student@example.com");
  await send.click();
  await expect(notice).toBeVisible();
  await expect(page.getByRole("button", { name: "Dismiss notification" })).toBeVisible();

  await notice.hover();
  await page.clock.fastForward(6_000);
  await expect(notice).toBeVisible();
  await email.hover();
  await page.clock.fastForward(5_100);
  await expect(notice).toHaveCount(0);
  await expect(send).toBeEnabled();
});

test("NFR-UX-02 a session warning fits the narrow viewport without shifting the sign-in form", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install();
  await page.goto("/sign-in?session=expired");
  const warning = page.getByRole("status").filter({ hasText: "Your session expired. Sign in again." });
  const dismiss = page.getByRole("button", { name: "Dismiss notification" });
  const email = page.getByLabel("Email address");
  await expect(warning).toBeInViewport({ ratio: 1 });
  await expect(dismiss).toBeInViewport({ ratio: 1 });
  expect((await dismiss.boundingBox())?.y).toBeGreaterThanOrEqual(56);
  const emailBounds = await email.boundingBox();
  await page.clock.fastForward(5_100);
  await expect(warning).toBeVisible();
  await page.clock.fastForward(3_100);
  await expect(warning).toHaveCount(0);
  expect(await email.boundingBox()).toEqual(emailBounds);
});
