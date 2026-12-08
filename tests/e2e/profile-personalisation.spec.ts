import { expect, test } from "@playwright/test";
import { expectAccessiblePage } from "../support/accessibility";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";

test.use({ trace: "off", screenshot: "off", video: "off" });

test("FR-PROFILE-01/02 edits interests and self-reported skills from Home before the diagnostic", async ({ page }) => {
  test.setTimeout(120_000);
  await withCourseAuthoringFixtures(async ({ createAccount, createTopic, password, runId }) => {
    const student = await createAccount("profile-student", "student");
    const topic = await createTopic();
    const interest = "Designing tiny programming languages";
    const skill = "Writing a basic parser";

    await page.setViewportSize({ width: 375, height: 780 });
    await page.goto("/sign-in");
    await page.getByLabel("Email").fill(student.email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/student$/);

    await page.getByRole("link", { name: "Interests & skills", exact: true }).press("Enter");
    await expect(page).toHaveURL(/\/student\/settings\/profile#interests-and-skills$/);
    const section = page.getByRole("region", { name: "Interests & skills" });
    const sectionHeading = section.getByRole("heading", { name: "Interests & skills" });
    await expect(sectionHeading).toBeInViewport();
    await expect(sectionHeading).toBeFocused();
    await expect(section.getByText("No interests saved.")).toBeVisible();
    await expect(section.getByText("No self-reported skills saved.")).toBeVisible();
    const addInterest = section.getByRole("button", { name: "Add interest", exact: true });
    await addInterest.press("Enter");

    const interestEditor = page.getByRole("dialog", { name: "Add interest" });
    const interestField = interestEditor.getByLabel("Interest", { exact: true });
    await expect(interestField).toBeFocused();
    await interestField.fill("   ");
    await interestEditor.getByRole("button", { name: "Save interest" }).press("Enter");
    await expect(interestField).toHaveAccessibleDescription("Enter an interest or skill.");
    await expect(interestField).toHaveValue("   ");
    await interestField.fill(interest);
    const profilePath = /\/student\/settings\/profile$/;
    let dropAddResponse = true;
    await page.route(profilePath, async (route) => {
      if (route.request().method() !== "POST" || !dropAddResponse) return route.continue();
      dropAddResponse = false;
      expect((await route.fetch()).ok()).toBe(true);
      await route.abort();
    });
    await interestEditor.getByRole("button", { name: "Save interest" }).press("Enter");
    await expect(interestEditor.getByRole("alert").filter({
      hasText: "Your change could not be confirmed. Try again.",
    })).toBeVisible();
    await expect(interestField).toHaveValue(interest);
    await interestEditor.getByRole("button", { name: "Save interest" }).press("Enter");
    await expect(interestEditor).toHaveCount(0);
    await expect(addInterest).toBeFocused();

    await section.getByRole("button", { name: "Add self-reported skill", exact: true }).click();
    const skillEditor = page.getByRole("dialog", { name: "Add self-reported skill" });
    await skillEditor.getByLabel("Self-reported skill", { exact: true }).fill(skill);
    await skillEditor.getByLabel("Catalogue topic (optional)").selectOption(topic);
    await skillEditor.getByRole("button", { name: "Save self-reported skill" }).click();
    await expect(skillEditor).toHaveCount(0);
    await page.reload();

    const skillRow = section.getByRole("listitem").filter({ hasText: skill });
    await expect(skillRow).toContainText(`${runId}-authoring-topic`);
    await expect(section.getByText(interest, { exact: true })).toHaveCount(1);
    await expectAccessiblePage(page);

    await section.getByRole("button", { name: `Edit interest: ${interest}` }).click();
    const editInterest = page.getByRole("dialog", { name: "Edit interest" });
    await editInterest.getByLabel("Interest", { exact: true }).fill("Designing compilers");
    await editInterest.getByRole("button", { name: "Save interest" }).click();
    await expect(section.getByText("Designing compilers", { exact: true })).toBeVisible();

    await skillRow.getByRole("button", { name: `Edit self-reported skill: ${skill}` }).click();
    await page.getByRole("dialog", { name: "Edit self-reported skill" })
      .getByRole("button", { name: "Remove self-reported skill" }).click();
    await expect(section.getByText("No self-reported skills saved.")).toBeVisible();
    await page.reload();
    await expect(section.getByText("No self-reported skills saved.")).toBeVisible();
  });
});
