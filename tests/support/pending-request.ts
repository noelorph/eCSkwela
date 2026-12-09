import { expect, type Locator, type Page, type Request, type Route } from "@playwright/test";

export async function submitAndCheckPending(
  page: Page,
  button: Locator,
  pendingMessage: string,
  checkWhilePending?: () => Promise<void>,
): Promise<void> {
  const path = new URL(page.url()).pathname;
  const requestPath = (url: URL) => url.pathname === path;
  const release = Promise.withResolvers<void>();
  const continued = Promise.withResolvers<void>();
  let submitted: Request | undefined;
  const interceptAction = async (route: Route) => {
    const request = route.request();
    if (request.method() !== "POST") {
      await route.continue();
      return;
    }
    submitted = request;
    try {
      await release.promise;
      await route.continue();
    } finally {
      continued.resolve();
    }
  };
  await page.route(requestPath, interceptAction);
  try {
    await button.click();
    await expect.poll(() => Boolean(submitted), { message: "Expected a POST for the pending action" }).toBe(true);
    await expect(button).toBeDisabled();
    await expect(button.locator(".action-spinner")).toBeVisible();
    await expect(page.locator('[aria-live="polite"]').and(page.getByText(pendingMessage, { exact: true }))).toHaveCount(1);
    await checkWhilePending?.();
    if (!submitted) throw new Error("Pending action POST was not captured");
    const response = page.waitForResponse((candidate) => candidate.request() === submitted, { timeout: 15_000 });
    release.resolve();
    await response;
  } finally {
    release.resolve();
    if (submitted) await continued.promise;
    await page.unroute(requestPath, interceptAction);
  }
}
