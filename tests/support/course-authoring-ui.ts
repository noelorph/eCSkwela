import { expect, type Locator, type Page } from "@playwright/test";

export async function createCourseThroughDialog(page: Page, title: string, format: "text" | "video" = "text") {
  await page.getByRole("button", { name: "Create course", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Create course draft", exact: true });
  await dialog.getByLabel("Working title", { exact: true }).fill(title);
  await dialog.getByLabel("Course format", { exact: true }).selectOption(format);
  await dialog.getByRole("button", { name: "Create draft", exact: true }).click();
}

export async function createSavedCourse(page: Page, title: string) {
  await createCourseThroughDialog(page, title);
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(page).toHaveURL(/\/professor\/courses\/[0-9a-f-]{36}$/);
}

export async function pasteLessonHtml(editor: Locator, html: string) {
  await expect(editor).toBeEditable();
  await editor.focus();
  await editor.evaluate((element, markup) => {
    const clipboard = new DataTransfer();
    clipboard.setData("text/html", markup);
    element.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: clipboard }));
  }, html);
}

export async function openEditorCompanion(panel: Locator, name: "Lesson outline" | "Question outline" | "Publication checklist") {
  const disclosure = panel.getByRole("button", { name: new RegExp(`^${name} · `) });
  if (await disclosure.isVisible() && await disclosure.getAttribute("aria-expanded") === "false") {
    await disclosure.click();
  }
  const companion = panel.getByRole("region", { name, exact: true });
  await expect(companion).toBeVisible();
  return companion;
}
