import { spawn } from "node:child_process";
import { once } from "node:events";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { z } from "zod";
import { expectAccessiblePage } from "../support/accessibility";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { createSavedCourse, openEditorCompanion } from "../support/course-authoring-ui";
import { assertIdleGenerationQueues, cleanGenerationFixtures, FIGURE_EXPLANATION, seedGenerationExtraction } from "../support/course-generation-fixtures";
import { assertHostedTestConfiguration } from "../support/hosted-project";

test.use({ viewport: { width: 380, height: 800 }, trace: "off", screenshot: "off", video: "off" });

const tab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true });
const panel = (page: Page, name: string) => page.getByRole("tabpanel", { name, exact: true });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function save(page: Page): Promise<void> {
  const control = button(page, "Save draft");
  await control.click();
  await expect(control).toBeDisabled();
  await expect(page.getByText("Draft saved", { exact: true })).toBeVisible();
}

test("FR-COURSE-05 and FR-ASSESS-01/02 generate, review and publish in the existing editors", async ({ page, context }) => {
  test.setTimeout(180_000);
  await assertIdleGenerationQueues();
  const { origin } = assertHostedTestConfiguration();
  const workerKey = process.env.ECSKWELA_TEST_WORKER_SUPABASE_SECRET_KEY;
  if (!workerKey?.startsWith("sb_secret_") || workerKey === process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Use separate isolated worker and fixture credentials.");
  }

  await withCourseAuthoringFixtures(async ({ runId, owner, password, createTopic }) => {
    let worker: ReturnType<typeof spawn> | undefined;
    let workerClosed: Promise<unknown> | undefined;
    let dirtyTab: Page | undefined;
    try {
      await createTopic("Logic");
      await page.goto("/sign-in");
      await page.getByLabel("Email").fill(owner.email);
      await page.getByLabel("Password").fill(password);
      await button(page, "Sign in").press("Enter");
      await expect(page).toHaveURL(/\/professor$/);
      await createSavedCourse(page, `${runId} manual authoring`);
      await button(page, "Write a lesson").click();
      await page.getByLabel("Lesson title", { exact: true }).fill("Manually written lesson");
      await page.getByRole("textbox", { name: "Lesson content", exact: true }).fill("Write and save a lesson with no import.");
      await save(page);
      await tab(page, "Assessments").click();
      await button(page, "Add assessment").click();
      await page.getByLabel("Assessment title", { exact: true }).fill("Manual assessment");
      await button(page, "Add question").click();
      await page.getByLabel("Question prompt", { exact: true }).fill("Which answer is correct?");
      await page.getByLabel("Option 1", { exact: true }).fill("This answer");
      await page.getByLabel("Option 2", { exact: true }).fill("A distractor");
      await page.getByLabel("Correct option", { exact: true }).selectOption("one");
      await page.getByLabel("Explanation", { exact: true }).fill("The first option is correct.");
      await save(page);
      const manualVersion = z.uuid().parse(new URL(page.url()).pathname.split("/").at(-1));
      await seedGenerationExtraction(runId, owner.id, manualVersion);
      await page.reload();
      await tab(page, "Upload and extract text").click();
      await expect(button(page, "Generate draft")).toHaveAttribute("aria-disabled", "true");
      await tab(page, "Assessments").click();
      await expect(page.getByLabel("Question prompt", { exact: true })).toBeEditable();

      await page.goto("/professor");
      await createSavedCourse(page, `${runId} generated course`);
      const editorUrl = page.url();
      const version = z.uuid().parse(new URL(editorUrl).pathname.split("/").at(-1));
      const source = await seedGenerationExtraction(runId, owner.id, version);
      await page.reload();
      await tab(page, "Upload and extract text").press("Enter");
      const extraction = page.getByRole("region", { name: "Extraction review", exact: true });
      const generate = button(page, "Generate draft");
      await generate.press("Enter");
      const composer = page.getByRole("textbox", { name: "Message draft chat" });
      const chat = page.getByRole("complementary", { name: "Draft chat (mock)", exact: true });
      await expect(composer).toBeFocused();

      for (const [message, expected] of [
        ["Make an essay", "Choose Multiple choice, True/false, or both for this draft assessment."],
        ["Use True/false", "Question types: True/false"],
        ["Use Multiple choice", "Question types: Multiple choice"],
        ["Also add true/false", "Question types: Multiple choice, True/false"],
      ]) {
        await composer.fill(message);
        await button(page, "Send").press("Enter");
        await expect(chat.getByText(expected)).toBeVisible();
      }
      await expectAccessiblePage(page);

      await button(page, "Course draft").press("Enter");
      await extraction.getByRole("button", { name: "Add professor-supplied text: Page 3", exact: true }).press("Enter");
      const supplied = extraction.getByLabel("Professor-supplied text", { exact: true });
      await supplied.fill(FIGURE_EXPLANATION);
      await extraction.getByLabel("Figure label (optional)").fill("Figure 3");
      await generate.press("Enter");
      const dialog = page.getByRole("dialog", { name: "Confirm source for generation" });
      await expect(dialog.getByText("Synthetic AND-OR handout.pdf", { exact: true })).toBeVisible();
      await expect(dialog.getByText("Question types: Multiple choice, True/false", { exact: true })).toBeVisible();
      await expect(dialog.getByText("Page 2", { exact: true })).toBeVisible();
      await dialog.getByRole("button", { name: "Cancel", exact: true }).press("Enter");
      await expect(generate).toBeFocused();
      await expect(supplied).toHaveValue(FIGURE_EXPLANATION);
      expect((await owner.client.rpc("course_generation_status", { p_version_id: version })).data).toBeNull();
      await generate.press("Enter");
      await page.route(editorUrl, async (route) => {
        const request = route.request();
        if (request.method() !== "POST" || !request.postData()?.includes(FIGURE_EXPLANATION)) {
          await route.fallback();
          return;
        }
        await route.fetch();
        await route.abort("failed");
      });
      await dialog.getByRole("button", { name: "Confirm and generate", exact: true }).press("Enter");
      const recheck = dialog.getByRole("button", { name: "Check generation request", exact: true });
      await expect(recheck).toBeVisible();
      await page.unroute(editorUrl);
      const uncertainJob = await owner.client.rpc("course_generation_status", { p_version_id: version });
      expect(uncertainJob).toMatchObject({ data: { state: "queued" }, error: null });
      await recheck.press("Enter");
      await expect(dialog).toBeHidden();
      await expect(page.getByText("Mock draft generation queued.", { exact: true }).first()).toBeVisible();
      expect(await owner.client.rpc("course_generation_status", { p_version_id: version })).toEqual(uncertainJob);
      await page.reload();
      await expect(page.getByText("Mock draft generation queued.", { exact: true })).toBeVisible();
      await button(page, "Draft chat").click();
      await expect(chat.getByRole("status")).toHaveText("Question types: Multiple choice, True/false");
      await button(page, "Course draft").click();
      await tab(page, "Assessments").click();

      dirtyTab = await context.newPage();
      await dirtyTab.goto(editorUrl);
      await button(dirtyTab, "Write a lesson").click();
      await dirtyTab.getByLabel("Lesson title", { exact: true }).fill("Keep this unsaved edit");
      worker = spawn(process.execPath, ["worker/authoring.ts"], {
        env: { NODE_ENV: "test", NEXT_PUBLIC_SUPABASE_URL: origin,
          SUPABASE_SECRET_KEY: workerKey, ECSKWELA_AUTHORING_TEST: "1" },
        stdio: "ignore",
      });
      workerClosed = once(worker, "close");

      await page.bringToFront();
      await expect(page.getByText("The generated draft was saved. Review the lessons and assessment separately."))
        .toBeVisible({ timeout: 60_000 });
      await expect(tab(page, "Assessments")).toHaveAttribute("aria-selected", "true");
      const assessment = panel(page, "Assessments");
      await expect(assessment.getByLabel("Assessment to edit")).toBeVisible();
      for (const label of ["Question authoring", "Answer key and feedback", "Assessment policies"]) {
        await expect(assessment.getByRole("heading", { name: label, exact: true })).toBeVisible();
      }
      await expect(button(page, "Add assessment")).toBeVisible();
      await expect(button(page, "Add question")).toBeVisible();
      const questionOutline = await openEditorCompanion(assessment, "Question outline");
      await questionOutline.getByRole("button", { name: /Which statement reflects the source at page 3, Figure 3/ }).click();
      await expect(assessment.getByLabel("Explanation", { exact: true })).toHaveValue(FIGURE_EXPLANATION);
      await expect(assessment.getByLabel("Correct option", { exact: true }).locator("option:checked"))
        .toContainText(FIGURE_EXPLANATION);
      const savedAssessments = await owner.client.from("assessment_versions").select("id,policy,reviewed_revision").eq("course_version_id", version);
      expect(savedAssessments.data).toEqual([{ id: expect.any(String), policy: null, reviewed_revision: null }]);
      const assessmentId = z.uuid().parse(savedAssessments.data?.[0]?.id);
      const storedQuestions = await owner.client.from("questions").select("id,type,prompt").eq("assessment_version_id", assessmentId);
      expect(new Set(storedQuestions.data?.map(({ type }) => type))).toEqual(new Set(["multiple_choice", "true_false"]));
      const citations = await owner.client.rpc("owned_course_generation_citations", { p_version_id: version });
      const reviewed = await owner.client.rpc("review_extraction", { p_run_id: source.run });
      const addition = z.object({ additions: z.tuple([z.object({ id: z.uuid() })]) }).parse(reviewed.data).additions[0];
      expect(citations.data).toEqual(expect.arrayContaining([expect.objectContaining({
        entity_kind: "question", entity_id: storedQuestions.data?.find(({ type, prompt }) =>
          type === "multiple_choice" && prompt?.includes("Figure 3"))?.id,
        run_id: source.run, review_revision: 1, reference: `${source.figure}/${addition.id}`,
      })]));

      await dirtyTab.bringToFront();
      await expect(dirtyTab.getByText("The generated draft was saved. Your unsaved edits still use an earlier draft revision."))
        .toBeVisible({ timeout: 20_000 });
      await expect(dirtyTab.getByLabel("Lesson title", { exact: true })).toHaveValue("Keep this unsaved edit");
      await button(dirtyTab, "Save draft").click();
      await expect(dirtyTab.getByText(/draft revision has changed|draft (?:has )?changed/i).first()).toBeVisible();
      await dirtyTab.close();
      dirtyTab = undefined;

      await tab(page, "Lessons").click();
      const lessons = panel(page, "Lessons");
      const outline = await openEditorCompanion(lessons, "Lesson outline");
      await expect(outline.getByRole("button", { name: "Add lesson", exact: true })).toBeVisible();
      await outline.getByRole("button", { name: /^\d+\.\s+Figure 3/ }).click();
      await expect(lessons.getByLabel("Lesson title", { exact: true })).toHaveValue("Figure 3");
      await button(page, "Preview as student").click();
      const preview = page.getByRole("region", { name: "Student preview", exact: true });
      await expect(preview.getByText(FIGURE_EXPLANATION, { exact: true })).toBeVisible();
      await preview.getByRole("button", { name: /back to editor/i }).click();

      await tab(page, "Review").click();
      const review = panel(page, "Review");
      const checklist = await openEditorCompanion(review, "Publication checklist");
      await expect(checklist.getByRole("button", { name: "Review the course draft", exact: true })).toBeVisible();
      await expect(checklist.getByRole("button", { name: "Confirm assessment review", exact: true })).toBeVisible();
      await expect(button(page, "Publish")).toBeDisabled();
      for (const requirement of await review.getByLabel("Required or optional", { exact: true }).all()) {
        await requirement.selectOption("true");
      }
      await save(page);
      await tab(page, "Assessments").click();
      await assessment.getByLabel("Passing percentage", { exact: true }).fill("75");
      await assessment.getByLabel("Attempt limit", { exact: true }).fill("unlimited");
      await assessment.getByLabel("Feedback timing", { exact: true }).selectOption("immediate");
      await assessment.getByLabel("Required or optional", { exact: true }).selectOption("true");
      await save(page);
      await button(page, "Confirm assessment review").click();
      await expect(assessment.getByText("Reviewed at the current revision.", { exact: true })).toBeVisible({ timeout: 20_000 });
      await tab(page, "Review").click();
      await button(page, "Confirm course review").click();
      await expect(button(page, "Publish")).toBeEnabled({ timeout: 20_000 });
      await button(page, "Publish").click();
      await expect(page.getByRole("heading", { name: "Published course", exact: true })).toBeVisible();
    } finally {
      await dirtyTab?.close();
      if (worker && worker.exitCode === null && worker.signalCode === null) worker.kill("SIGTERM");
      await workerClosed;
      await cleanGenerationFixtures(runId, owner.id);
    }
  });
});
