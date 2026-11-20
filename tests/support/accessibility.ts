import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page } from "@playwright/test";

export async function expectAccessiblePage(page: Page): Promise<void> {
  await expect(page.locator("main:visible h1:visible")).toHaveCount(1);
  // The approved axe and Playwright pins resolve distinct playwright-core declaration versions.
  // @ts-expect-error The runtime Page is supported by axe's Playwright adapter.
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations.map(({ id, impact }) => ({ id, impact }))).toEqual([]);
}

export async function expectControlAtDoubleZoom(page: Page, control: Locator): Promise<void> {
  const viewport = page.viewportSize();
  await page.setViewportSize({ width: 640, height: 900 });
  const zoom = await page.addStyleTag({ content: "html { zoom: 2; }" });
  try {
    await control.evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
    await expect(control).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
      .toBe(true);
  } finally {
    await zoom.evaluate((style) => style.parentNode?.removeChild(style));
    if (viewport) await page.setViewportSize(viewport);
  }
}
