import { expect, type Locator, type Page, type Route } from "@playwright/test";

export async function submitAndCheckPending(
  page: Page,
  button: Locator,
  pendingLabel: string,
  checkWhilePending?: () => Promise<void>,
): Promise<void> {
  const path = new URL(page.url()).pathname;
  const requestPath = (url: URL) => url.pathname === path;
  let releaseRequest: () => void = () => {};
  const waiting = new Promise<void>((resolve) => { releaseRequest = resolve; });
  const interceptAction = async (route: Route) => {
    if (route.request().method() === "POST") await waiting;
    await route.continue();
  };
  await page.route(requestPath, interceptAction);
  const submitted = page.waitForResponse((response) =>
    requestPath(new URL(response.url())) && response.request().method() === "POST",
  );
  try {
    await button.click();
    await expect(page.getByRole("button", { name: pendingLabel, exact: true })).toBeDisabled();
    await checkWhilePending?.();
  } finally {
    releaseRequest();
    await submitted;
    await page.unroute(requestPath, interceptAction);
  }
}
