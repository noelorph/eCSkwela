import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { z } from "zod";
import { API_PATHS } from "@/src/config/api-paths";
import { pdfFixture } from "../fixtures/phase-03/documents/fixtures";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { createSavedCourse, openEditorCompanion } from "../support/course-authoring-ui";
import { assertIdleGenerationQueues, cleanGenerationFixtures, FIGURE_EXPLANATION, seedGenerationExtraction } from "../support/course-generation-fixtures";
import { assertHostedTestConfiguration } from "../support/hosted-project";

test.use({ viewport: { width: 380, height: 800 }, actionTimeout: 20_000, navigationTimeout: 30_000,
  trace: "off", screenshot: "off", video: "off" });

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const tab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true });
const editor = (page: Page, name: string) => page.getByRole("tabpanel", { name, exact: true });
const chat = (page: Page) => page.getByRole("complementary", { name: "Draft chat (mock)", exact: true });
const composer = (page: Page) => chat(page).getByRole("textbox", { name: "Message draft chat", exact: true });
const explanation = (page: Page) => editor(page, "Assessments").getByLabel("Explanation", { exact: true });
const proposal = (page: Page) => chat(page).getByRole("region", { name: /^Suggested revision/ });

async function send(page: Page, message: string): Promise<void> {
  await composer(page).fill(message);
  await button(page, "Send").press("Enter");
  await expect(composer(page)).toHaveValue("", { timeout: 20_000 });
}

async function save(page: Page): Promise<void> {
  await button(page, "Save draft").press("Enter");
  await expect(page.getByText("Draft saved", { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(button(page, "Edit course details")).toBeEnabled({ timeout: 20_000 });
  await expect(button(page, "Save draft")).toBeDisabled();
}

async function openFigureQuestion(page: Page): Promise<void> {
  await tab(page, "Assessments").press("Enter");
  const assessments = editor(page, "Assessments");
  await expect(assessments.getByRole("combobox", { name: "Assessment to edit" })).toBeEnabled({ timeout: 20_000 });
  const outline = await openEditorCompanion(assessments, "Question outline");
  await outline.getByRole("button", { name: /Which statement reflects the source at page 3, Figure 3/ }).press("Enter");
}

async function confirmReviews(page: Page): Promise<void> {
  await tab(page, "Assessments").press("Enter");
  const reviewAssessment = button(page, "Confirm assessment review");
  const assessed = editor(page, "Assessments").getByText("Reviewed at the current revision.", { exact: true });
  if (!(await assessed.isVisible())) {
    await expect(reviewAssessment).toBeEnabled();
    await reviewAssessment.press("Enter");
  }
  await expect(assessed).toBeVisible({ timeout: 20_000 });
  await tab(page, "Review").press("Enter");
  const reviewCourse = button(page, "Confirm course review");
  const publish = button(page, "Publish");
  await expect(button(page, "Edit course details")).toBeEnabled();
  if (!(await publish.isEnabled())) {
    await expect(reviewCourse).toBeEnabled();
    await reviewCourse.press("Enter");
  }
  await expect(publish).toBeEnabled({ timeout: 20_000 });
}

test("FR-COURSE-05/06 and FR-ASSESS-02 trace and revise Figure 3, save atomically, and review before publishing", async ({ page, context }) => {
  test.setTimeout(320_000);
  await assertIdleGenerationQueues();
  const { origin } = assertHostedTestConfiguration();
  const workerKey = process.env.ECSKWELA_TEST_WORKER_SUPABASE_SECRET_KEY;
  if (!workerKey?.startsWith("sb_secret_") || workerKey === process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Use separate isolated worker and fixture credentials.");
  }

  await withCourseAuthoringFixtures(async ({ runId, owner, password, createTopic }) => {
    let worker: ReturnType<typeof spawn> | undefined;
    let workerClosed: Promise<unknown> | undefined;
    let source: Awaited<ReturnType<typeof seedGenerationExtraction>> | undefined;
    let secondTab: Page | undefined;
    try {
      await createTopic("Logic");
      await page.goto("/sign-in");
      await page.getByLabel("Email").fill(owner.email);
      await page.getByLabel("Password").fill(password);
      await button(page, "Sign in").press("Enter");
      await expect(page).toHaveURL(/\/professor$/);
      await createSavedCourse(page, `${runId} generated revisions`);
      const editorUrl = page.url();
      const version = z.uuid().parse(new URL(editorUrl).pathname.split("/").at(-1));
      const original = pdfFixture(["native", "empty", "and-or"]);
      source = await seedGenerationExtraction(runId, owner.id, version, original);
      await page.reload();
      await tab(page, "Upload and extract text").press("Enter");
      await button(page, "Generate draft").press("Enter");
      await send(page, "Use Multiple choice");
      await expect(chat(page).getByRole("status")).toHaveText("Question types: Multiple choice");
      await button(page, "Course draft").press("Enter");
      await button(page, "Add professor-supplied text: Page 3").press("Enter");
      await page.getByLabel("Professor-supplied text", { exact: true }).fill(FIGURE_EXPLANATION);
      await page.getByLabel("Figure label (optional)").fill("Figure 3");
      await button(page, "Generate draft").press("Enter");
      await button(page, "Confirm and generate").press("Enter");
      await expect(page.getByText("Mock draft generation queued.", { exact: true }).first()).toBeVisible();

      worker = spawn(process.execPath, ["worker/authoring.ts"], {
        env: { NODE_ENV: "test", NEXT_PUBLIC_SUPABASE_URL: origin,
          SUPABASE_SECRET_KEY: workerKey, ECSKWELA_AUTHORING_TEST: "1" },
        stdio: "ignore",
      });
      workerClosed = once(worker, "close");
      await expect(page.getByText("The generated draft was saved. Review the lessons and assessment separately."))
        .toBeVisible({ timeout: 60_000 });

      await openFigureQuestion(page);
      const view = editor(page, "Assessments").getByRole("button", { name: "View source", exact: true });
      await view.press("Enter");
      const sourceDialog = page.getByRole("dialog", { name: "Generation source" });
      const passages = sourceDialog.getByRole("region", { name: "Confirmed passages" });
      await expect(passages.getByText("Page 3, Figure 3 · Professor addition")).toBeVisible();
      await expect(passages.getByText(FIGURE_EXPLANATION, { exact: true })).toBeVisible();
      await expect(sourceDialog.getByRole("region", { name: "Current draft content" }).getByText("Correct answer")).toBeVisible();
      const downloadPathname = API_PATHS.FILES.DOWNLOAD(source.source);
      const downloadPromise = page.waitForEvent("download", { timeout: 30_000 });
      const originalResponse = page.waitForResponse((response) => new URL(response.url()).pathname === downloadPathname,
        { timeout: 30_000 });
      await button(page, "Download original").press("Enter");
      const [download, response] = await Promise.all([downloadPromise, originalResponse]);
      expect(response.status()).toBe(200);
      expect(download.suggestedFilename()).toBe("Synthetic AND-OR handout.pdf");
      const downloadPath = await download.path();
      if (!downloadPath) throw new Error("The browser did not download the original.");
      expect(await readFile(downloadPath)).toEqual(original);
      await page.keyboard.press("Escape");
      await expect(view).toBeFocused();

      await tab(page, "Review").press("Enter");
      for (const field of await editor(page, "Review").getByLabel("Required or optional", { exact: true }).all()) {
        await field.selectOption("true");
      }
      await tab(page, "Assessments").press("Enter");
      const assessment = editor(page, "Assessments");
      await assessment.getByLabel("Passing percentage", { exact: true }).fill("75");
      await assessment.getByLabel("Attempt limit", { exact: true }).fill("unlimited");
      await assessment.getByLabel("Feedback timing", { exact: true }).selectOption("immediate");
      await assessment.getByLabel("Required or optional", { exact: true }).selectOption("true");
      await save(page);
      await confirmReviews(page);

      const assessments = await owner.client.from("assessment_versions").select("id").eq("course_version_id", version).single();
      if (assessments.error) throw assessments.error;
      const assessmentId = assessments.data.id;
      const questions = await owner.client.from("questions").select("id").eq("assessment_version_id", assessmentId)
        .ilike("prompt", "%Figure 3%").single();
      if (questions.error) throw questions.error;
      const questionId = questions.data.id;
      const lessons = await owner.client.from("lessons").select("id").eq("course_version_id", version).eq("title", "Figure 3").single();
      if (lessons.error) throw lessons.error;
      const lessonId = lessons.data.id;

      await tab(page, "Lessons").press("Enter");
      const outline = await openEditorCompanion(editor(page, "Lessons"), "Lesson outline");
      await outline.getByRole("button", { name: /^\d+\.\s+Figure 3/ }).press("Enter");
      await page.getByLabel("Lesson title", { exact: true }).fill("Figure 3 eligibility example");
      await openFigureQuestion(page);
      await button(page, "Draft chat").press("Enter");
      await send(page, "Shorten all questions.");
      await expect(chat(page).getByRole("log")).toContainText("Which generated lesson or question should we work on?");
      await button(page, "Course draft").press("Enter");
      await assessment.getByRole("button", { name: "Ask chat", exact: true }).press("Enter");
      await expect(composer(page)).toBeFocused();
      await expect(chat(page).getByText(/Selected for chat.*Figure 3/)).toBeVisible();
      await send(page, "Why is the answer correct?");
      await expect(chat(page).getByRole("log")).toContainText(FIGURE_EXPLANATION);
      await send(page, "Make both scholarships required.");
      await expect(chat(page).getByRole("log")).toContainText("The request changes the rule in the confirmed source.");
      await send(page, "Shorten the explanation.");
      await expect(proposal(page).last()).toContainText(FIGURE_EXPLANATION);
      await send(page, "Make the explanation more concise.");
      await expect(proposal(page).first()).toContainText("Replaced by a later suggestion");
      await proposal(page).last().getByRole("button", { name: "Dismiss", exact: true }).press("Enter");
      await expect(proposal(page).last()).toContainText("Dismissed");
      await send(page, "Shorten the explanation.");

      await button(page, "Course draft").press("Enter");
      const localExplanation = "Local edit while the suggestion is open.";
      await explanation(page).fill(localExplanation);
      await button(page, "Draft chat").press("Enter");
      await proposal(page).last().getByRole("button", { name: "Apply", exact: true }).press("Enter");
      await expect(chat(page).getByRole("status")).toContainText("Review the refreshed comparison");
      await expect(proposal(page).last()).toContainText(localExplanation);
      await proposal(page).last().getByRole("button", { name: "Apply", exact: true }).click();
      await expect(explanation(page)).toBeVisible();
      await expect(explanation(page)).not.toHaveValue(localExplanation);
      const applied = await explanation(page).inputValue();
      expect(applied).not.toBe(FIGURE_EXPLANATION);
      await expect(assessment.getByRole("heading", { name: /^Question \d+/ })).toBeFocused();

      const storedExplanation = () => owner.client.rpc("assessment_author_keys", { p_version_id: assessmentId })
        .eq("question_id", questionId).single();
      const storedLesson = () => owner.client.from("lessons").select("title").eq("id", lessonId).single();
      expect(await storedExplanation()).toMatchObject({ data: { explanation: FIGURE_EXPLANATION }, error: null });
      expect(await storedLesson()).toMatchObject({ data: { title: "Figure 3" }, error: null });
      await page.reload();
      await button(page, "Draft chat").press("Enter");
      await expect(proposal(page).last()).toContainText("Applied to draft · Unsaved");
      await expect(proposal(page).filter({ hasText: "Dismissed" })).toBeVisible();
      await button(page, "Course draft").press("Enter");
      await save(page);
      expect(await storedExplanation()).toMatchObject({ data: { explanation: applied }, error: null });
      expect(await storedLesson()).toMatchObject({ data: { title: "Figure 3 eligibility example" }, error: null });
      await button(page, "Draft chat").press("Enter");
      await expect(proposal(page).last()).toContainText("Saved to draft");
      await button(page, "Course draft").press("Enter");
      await expect(explanation(page)).toHaveValue(applied);
      await view.click();
      await expect(passages.getByText(FIGURE_EXPLANATION, { exact: true })).toBeVisible();
      await button(page, "Close").press("Enter");
      await expect(view).toBeFocused();
      await tab(page, "Review").press("Enter");
      await expect(button(page, "Confirm course review")).toBeEnabled();
      await tab(page, "Assessments").press("Enter");
      await expect(button(page, "Confirm assessment review")).toBeEnabled();
      await confirmReviews(page);

      await openFigureQuestion(page);
      await explanation(page).fill("First tab pending question edit.");
      await assessment.getByRole("button", { name: "Ask chat", exact: true }).press("Enter");
      await send(page, "Shorten the explanation.");
      secondTab = await context.newPage();
      await secondTab.goto(editorUrl);
      await openFigureQuestion(secondTab);
      await explanation(secondTab).fill("Newer saved question explanation.");
      await save(secondTab);
      await expect(button(secondTab, "Confirm assessment review")).toBeEnabled();
      await tab(secondTab, "Review").press("Enter");
      await expect(button(secondTab, "Confirm course review")).toBeDisabled();
      await secondTab.close();
      secondTab = undefined;

      await page.bringToFront();
      await proposal(page).last().getByRole("button", { name: "Apply", exact: true }).press("Enter");
      await expect(proposal(page).last()).toContainText("Stale");
      await button(page, "Course draft").press("Enter");
      await expect(explanation(page)).toHaveValue("First tab pending question edit.");
      await button(page, "Save draft").press("Enter");
      await expect(page.getByText(/saved draft has changed/i).first()).toBeVisible();
      expect(await storedExplanation()).toMatchObject({ data: { explanation: "Newer saved question explanation." }, error: null });
      await button(page, "Discard unsaved changes and reload").press("Enter");
      await confirmReviews(page);

      await tab(page, "Lessons").press("Enter");
      const savedOutline = await openEditorCompanion(editor(page, "Lessons"), "Lesson outline");
      await savedOutline.getByRole("button", { name: /^\d+\.\s+Figure 3 eligibility example/ }).press("Enter");
      await page.getByLabel("Lesson title", { exact: true }).fill("Figure 3 eligibility rule");
      await save(page);
      await tab(page, "Review").press("Enter");
      await expect(button(page, "Confirm course review")).toBeEnabled();
      await expect(button(page, "Publish")).toBeDisabled();
      await tab(page, "Assessments").press("Enter");
      await expect(button(page, "Confirm assessment review")).toBeEnabled();
      await confirmReviews(page);
      await button(page, "Publish").press("Enter");
      await expect(page.getByRole("heading", { name: "Published course", exact: true })).toBeVisible();
    } finally {
      await secondTab?.close();
      if (worker && worker.exitCode === null && worker.signalCode === null) worker.kill("SIGTERM");
      await workerClosed;
      try {
        await source?.removeOriginal();
      } finally {
        await cleanGenerationFixtures(runId, owner.id);
      }
    }
  });
});
