import { randomUUID } from "node:crypto";
import { expect, test, type Page, type Route } from "@playwright/test";
import { expectAccessiblePage } from "../support/accessibility";
import { createCourseThroughDialog, createSavedCourse, openEditorCompanion, pasteLessonHtml } from "../support/course-authoring-ui";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";

test.use({ trace: "off", screenshot: "off", video: "off" });

async function signIn(page: Page, email: string, password: string, role: "professor" | "student"): Promise<void> {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${role}$`));
}

async function saveDraft(page: Page): Promise<void> {
  const saved = page.getByRole("status").filter({ hasText: /^Draft saved\.$/ });
  if (await saved.isVisible()) {
    await page.getByRole("button", { name: "Dismiss notification" }).click();
    await expect(saved).toHaveCount(0);
  }
  const save = page.getByRole("button", { name: "Save draft", exact: true });
  await save.click();
  await expect(saved).toBeVisible();
  await expect(save).not.toHaveAttribute("aria-busy", "true");
}

test("FR-COURSE-01 keeps lessons and multiple assessments tab-local until one explicit save", async ({ page, context }) => {
  test.setTimeout(180_000);
  await withCourseAuthoringFixtures(async ({ runId, owner, password }) => {
    await signIn(page, owner.email, password, "professor");
    await page.getByRole("button", { name: "Create course", exact: true }).click();
    const creation = page.getByRole("dialog", { name: "Create course draft" });
    await creation.getByLabel(/title/i).fill(runId + "-Working copy");
    await creation.getByLabel("Course summary", { exact: true }).fill("Model records and their relationships.");
    await creation.getByRole("checkbox", { name: "Software Engineering", exact: true }).check();
    await creation.getByRole("checkbox", { name: "Data Science", exact: true }).check();
    await creation.getByRole("button", { name: "Create draft", exact: true }).click();
    const rows = () => owner.client.from("course_versions").select("id, title").like("title", runId + "-%");
    await expect(page.getByRole("tab", { name: "Lessons", exact: true })).toBeVisible();
    expect(await rows()).toMatchObject({ error: null, data: [] });
    await page.getByRole("button", { name: "Write a lesson", exact: true }).click();
    await page.getByLabel("Lesson title", { exact: true }).fill("Primary keys");
    await page.getByRole("tab", { name: "Assessments" }).click();
    for (const title of ["Keys", "Joins"]) {
      await page.getByRole("button", { name: "Add assessment", exact: true }).click();
      await page.getByLabel("Assessment title", { exact: true }).fill(title);
      await page.getByLabel("Question prompt", { exact: true }).fill(title + " question");
      await page.getByLabel("Option 1", { exact: true }).fill(title + " answer");
      await page.getByLabel("Correct option", { exact: true }).selectOption("one");
      await page.getByLabel("Explanation", { exact: true }).fill(title + " feedback");
    }
    await page.getByRole("tab", { name: "Review" }).click();
    await page.reload();
    await page.getByRole("tab", { name: "Assessments" }).click();
    const selector = page.getByLabel("Assessment to edit");
    await selector.selectOption({ label: "Keys" });
    await expect(page.getByLabel("Question prompt", { exact: true })).toHaveValue("Keys question");
    await expect(page.getByLabel("Explanation", { exact: true })).toHaveValue("Keys feedback");
    expect(await rows()).toMatchObject({ error: null, data: [] });
    await page.getByRole("tab", { name: "Review" }).click();
    const newDraftUrl = page.url();
    let finishSave!: () => void;
    const saveGate = new Promise<void>((resolve) => { finishSave = resolve; });
    const holdSave = async (route: Route) => {
      if (route.request().headers()["next-action"]) await saveGate;
      await route.continue();
    };
    await page.route(newDraftUrl, holdSave);
    try {
      await Promise.all([
        page.waitForRequest((request) => Boolean(request.headers()["next-action"])),
        page.getByRole("button", { name: "Save draft", exact: true }).click(),
      ]);
      await page.getByRole("tab", { name: "Assessments" }).click();
      await expect(selector).toBeVisible();
    } finally {
      finishSave();
    }
    await expect(page).toHaveURL(/\/professor\/courses\/[0-9a-f-]{36}$/);
    await page.unroute(newDraftUrl, holdSave);
    await expect(page.getByRole("tab", { name: "Assessments" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByLabel("Explanation", { exact: true })).toHaveValue("Keys feedback");
    expect((await rows()).data).toHaveLength(1);
    await page.getByRole("tab", { name: "Lessons" }).click();
    await expect(page.getByLabel("Lesson title", { exact: true })).toHaveValue("Primary keys");
    await page.getByLabel("Lesson title", { exact: true }).fill("Only in the first tab");
    const freshTab = await context.newPage();
    try {
      await freshTab.goto(page.url());
      await expect(freshTab.getByLabel("Lesson title", { exact: true })).toHaveValue("Primary keys");
      await freshTab.getByRole("button", { name: "Edit course details" }).click();
      await expect(freshTab.getByRole("checkbox", { name: "Software Engineering", exact: true })).toBeChecked();
      await expect(freshTab.getByRole("checkbox", { name: "Data Science", exact: true })).toBeChecked();
      await freshTab.getByRole("button", { name: "Cancel", exact: true }).click();
      await freshTab.getByRole("tab", { name: "Assessments" }).click();
      await freshTab.getByLabel("Assessment to edit").selectOption({ label: "Joins" });
      await expect(freshTab.getByLabel("Question prompt", { exact: true })).toHaveValue("Joins question");
      await expect(freshTab.getByLabel("Explanation", { exact: true })).toHaveValue("Joins feedback");
      const authoring = freshTab.getByRole("region", { name: "Question authoring", exact: true });
      const outline = freshTab.getByRole("region", { name: "Question outline", exact: true });
      const feedback = freshTab.getByRole("region", { name: "Answer key and feedback", exact: true });
      const policies = freshTab.getByRole("region", { name: "Assessment policies", exact: true });
      const bounds = (element: typeof outline) => element.evaluate(node => {
        const { left, right, top, bottom } = node.getBoundingClientRect();
        return { left, right, top: top + scrollY, bottom: bottom + scrollY };
      });
      await freshTab.setViewportSize({ width: 1440, height: 900 });
      const desktop = await Promise.all([authoring, outline, feedback, policies].map(bounds));
      expect(desktop[0].right).toBeLessThan(desktop[1].left);
      expect(desktop[1].bottom).toBeLessThan(desktop[2].top);
      expect(desktop[2].bottom).toBeLessThan(desktop[3].top);
      for (let index = 0; index < 10; index++) {
        await outline.getByRole("button", { name: "Add question", exact: true }).click();
      }
      expect((await bounds(feedback)).top).toBe(desktop[2].top);
      expect(await outline.evaluate(node => node.scrollHeight > node.clientHeight)).toBe(true);
      await outline.focus();
      await outline.press("End");
      await expect.poll(() => outline.evaluate(node => node.scrollTop)).toBeGreaterThan(0);
      await freshTab.setViewportSize({ width: 390, height: 800 });
      expect((await bounds(authoring)).bottom).toBeLessThan((await bounds(outline)).top);
      await expect.poll(() => freshTab.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    } finally {
      await freshTab.close();
    }
  });
});

test("FR-COURSE-01 drags the first lesson to the end using viewport edge scrolling", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1280, height: 600 });
  await withCourseAuthoringFixtures(async ({ runId, owner, password }) => {
    await signIn(page, owner.email, password, "professor");
    const courseTitle = `${runId}-Long lesson outline`;
    await createSavedCourse(page, courseTitle);
    await expect(page).toHaveURL(/\/professor\/courses\/[0-9a-f-]{36}$/);
    const version = await owner.client.from("course_versions").select("id, draft_revision").single();
    if (version.error) throw new Error("Expected the created draft.");
    const lessons = Array.from({ length: 24 }, (_, index) => ({
      id: randomUUID(), position: index + 1, title: `Lesson ${index + 1}`, body_markdown: "Example lesson",
    }));
    expect((await owner.client.rpc("save_course_draft", {
      p_version_id: version.data.id, p_expected_revision: version.data.draft_revision, p_changes: { lessons },
    })).error).toBeNull();
    await page.reload();
    await expect(page.getByRole("heading", { name: courseTitle, exact: true })).toBeFocused();

    await expect(page.getByRole("tab", { name: "Course details" })).toHaveCount(0);
    const outline = page.getByRole("region", { name: "Lesson outline", exact: true });
    const panel = page.getByRole("tabpanel", { name: "Lessons", exact: true });
    const container = panel.locator("[data-editor-container]");
    const disclosure = panel.getByRole("button", { name: "Lesson outline · 24 lessons", exact: true });
    const lessonTitle = panel.getByLabel("Lesson title", { exact: true });
    await container.evaluate((element) => { element.style.inlineSize = "580px"; });
    await expect(disclosure).toHaveAttribute("aria-expanded", "false");
    await expect(outline).toBeHidden();
    await lessonTitle.fill("Unsaved lesson title");
    await disclosure.press("Enter");
    await expect(outline).toBeVisible();
    await disclosure.press("Space");
    await expect(outline).toBeHidden();
    await container.evaluate((element) => { element.style.inlineSize = "581px"; });
    await expect(disclosure).toBeHidden();
    await expect(outline).toBeVisible();
    await expect(lessonTitle).toHaveValue("Unsaved lesson title");
    await lessonTitle.fill("Lesson 1");
    await container.evaluate((element) => { element.style.removeProperty("inline-size"); });

    const firstTitle = outline.getByRole("button", { name: "1. Lesson 1", exact: true });
    const lastTitle = outline.getByRole("button", { name: "24. Lesson 24", exact: true });
    await firstTitle.scrollIntoViewIfNeeded();
    const first = await firstTitle.boundingBox();
    if (!first) throw new Error("Expected the first lesson title to be visible.");
    const x = first.x + first.width / 2;
    const startScroll = await page.evaluate(() => window.scrollY);
    await page.clock.install();
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1_000));
    try {
      await page.mouse.move(x, first.y + first.height / 2);
      await page.mouse.down();
      await page.mouse.move(x, 595);
      await page.clock.runFor(600);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(startScroll);
      await page.clock.runFor(8_000);
      const lastCard = await lastTitle.locator("xpath=..").boundingBox();
      if (!lastCard) throw new Error("Expected the last lesson card.");
      expect(lastCard.y + lastCard.height).toBeLessThanOrEqual(600);
      await page.mouse.move(x, lastCard.y + lastCard.height - 4);
      await page.mouse.up();
    } finally {
      await page.clock.resume();
    }
    await expect(outline.getByRole("button", { name: "24. Lesson 1", exact: true })).toHaveAttribute("aria-current", "true");
  });
});

async function publishDraft(page: Page): Promise<void> {
  const review = page.getByRole("tabpanel", { name: "Review" });
  await review.getByRole("button", { name: "Confirm course review", exact: true }).click();
  const publish = review.getByRole("button", { name: "Publish", exact: true });
  await expect(publish).toBeEnabled();
  await publish.click();
  await expect(page.getByRole("heading", { name: "Published course", exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("status").filter({ hasText: /^Course published\.$/ })).toBeVisible();
}

test("FR-COURSE-01 keeps the creation dialog editable when tab storage is unavailable", async ({ page }) => {
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (this === sessionStorage && key.startsWith("ecskwela:course-working-copy:") && !sessionStorage.getItem("allow-test-write")) {
        throw new DOMException("Storage full", "QuotaExceededError");
      }
      set.call(this, key, value);
    };
  });
  await withCourseAuthoringFixtures(async ({ owner, password, runId }) => {
    await signIn(page, owner.email, password, "professor");
    await createCourseThroughDialog(page, runId + "-Storage");
    const dialog = page.getByRole("dialog", { name: "Create course draft" });
    await expect(dialog.getByRole("alert").filter({ hasText: /storage/i })).toBeVisible();
    await expect(dialog.getByLabel("Working title")).toHaveValue(runId + "-Storage");
    await page.evaluate(() => sessionStorage.setItem("allow-test-write", "1"));
    await dialog.getByRole("button", { name: "Create draft" }).click();
    await expect(page.getByRole("tab", { name: "Lessons" })).toBeVisible();
    expect(await owner.client.from("course_versions").select("id").eq("title", runId + "-Storage")).toMatchObject({ error: null, data: [] });
  });
});

test("FR-COURSE-01 and NFR-MAINT-03 recover the first save after the response is lost", async ({ page }) => {
  test.setTimeout(180_000);
  await withCourseAuthoringFixtures(async ({ owner, password, runId }) => {
    await signIn(page, owner.email, password, "professor");
    await createCourseThroughDialog(page, runId + "-Retry");
    await expect(page.getByRole("tab", { name: "Lessons" })).toBeVisible();
    const url = page.url();
    const loseSave = async (route: Route) => {
      if (!route.request().headers()["next-action"]) return route.fallback();
      await route.fetch();
      await route.abort("failed");
    };
    await page.route(url, loseSave);
    try {
      await Promise.all([
        page.waitForEvent("requestfailed", req => Boolean(req.headers()["next-action"])),
        page.getByRole("button", { name: "Save draft", exact: true }).click(),
      ]);
    } finally {
      await page.unroute(url, loseSave);
    }
    const saved = await owner.client.from("course_versions").select("id").eq("title", runId + "-Retry").single();
    if (saved.error) throw new Error("Expected the first save to commit before its response was lost.");
    await page.reload();
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(saved.data.id + "$"));
    expect(await owner.client.from("course_versions").select("id").eq("title", runId + "-Retry")).toMatchObject({ error: null, data: [saved.data] });
  });
});

test("FR-ROLE-02, FR-COURSE-01/06 and FR-ASSESS-01/03/04 persist and review a mixed assessment and keep enrollments pinned after revision", async ({
  page, browser, baseURL,
}) => {
  test.setTimeout(240_000);
  await withCourseAuthoringFixtures(async ({ runId, password, owner, createAccount, createTopic }) => {
    const title = `${runId}-Authoring workflow`;
    const firstLesson = "Foundations";
    const secondLesson = "Practice";
    const originalHeading = "Original practice notes";
    const revisedHeading = "Revised practice notes";
    const firstPrompt = "Which statement describes testing?";
    const authoredPrompt = `  ${firstPrompt}  `;
    const authoredOption = "    programBehavior()  ";
    const authoredExplanation = "    const result = programBehavior();\n    expect(result).toBe(true);\n";
    const secondPrompt = "Can regression tests protect a fix?";
    const original = await createAccount("original", "student");
    const newlyEnrolled = await createAccount("new", "student");
    const topic = await createTopic();

    await signIn(page, owner.email, password, "professor");
    await createSavedCourse(page, title);
    await expect(page).toHaveURL(/\/professor\/courses\/[0-9a-f-]{36}$/);
    const firstEditor = new URL(page.url()).pathname;
    const originalVersionId = firstEditor.split("/").at(-1);
    if (!originalVersionId) throw new Error("The draft did not have a course version.");

    await test.step("Save an incomplete draft from Review and reopen it", async () => {
      await page.getByRole("button", { name: "Write a lesson", exact: true }).click();
      await page.getByLabel("Lesson title", { exact: true }).fill(firstLesson);
      await page.getByRole("tab", { name: "Review", exact: true }).click();
      await expect(page.getByRole("dialog", { name: "Unsaved changes" })).toHaveCount(0);
      await saveDraft(page);
      const review = page.getByRole("tabpanel", { name: "Review" });
      await expect(review).toBeVisible();
      await expect(review.getByRole("button", { name: "Publish", exact: true })).toBeDisabled();

      await page.getByRole("link", { name: "Home", exact: true }).click();
      const row = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
      await expect(row.getByText("Draft", { exact: true })).toBeVisible();
      await row.getByRole("link", { name: "Continue draft", exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`${firstEditor}$`));
      await page.getByRole("tab", { name: "Lessons", exact: true }).click();
      await expect(page.getByLabel("Lesson title", { exact: true })).toHaveValue(firstLesson);
      await expect(page.getByRole("textbox", { name: "Lesson content", exact: true })).toHaveText("");
      await page.getByRole("button", { name: "Edit course details" }).click();
      await page.getByLabel("Course summary", { exact: true }).fill("Discard this temporary change.");
      await page.getByRole("button", { name: "Cancel", exact: true }).click();
    });

    await test.step("Reorder two lessons and complete requirements from Review", async () => {
      await page.getByRole("button", { name: "Edit course details" }).click();
      await expect(page.getByLabel("Course summary", { exact: true })).toHaveValue("");
      await page.getByLabel("Course summary", { exact: true }).fill("Study foundations and put them into practice.");
      await page.getByRole("button", { name: "Apply changes" }).click();
      await saveDraft(page);
      await page.getByRole("tab", { name: "Lessons", exact: true }).click();
      const editor = page.getByRole("textbox", { name: "Lesson content", exact: true });
      await pasteLessonHtml(editor, `<h2>First lesson</h2><p>A <strong>tested fix</strong>.</p>
        <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">1. </span>Arrange</p>
        <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">2. </span>Assert</p>`);
      await expect(editor.locator("ol > li")).toHaveText(["Arrange", "Assert"]);
      await page.getByRole("button", { name: "Add lesson", exact: true }).click();
      await page.getByLabel("Lesson title", { exact: true }).fill(secondLesson);
      const code = "if ready:\n    print('Hello')";
      await pasteLessonHtml(editor, `<h2>${originalHeading}</h2><pre><code>${code}</code></pre>
        <table><thead><tr><th>Algorithm</th><th>Complexity</th></tr></thead>
        <tbody><tr><td>Binary search</td><td>O(log n)</td></tr></tbody></table>`);
      await expect(page.getByRole("heading", { name: originalHeading, exact: true })).toBeVisible();
      const outline = page.getByRole("region", { name: "Lesson outline", exact: true });
      const originalFirst = outline.getByRole("button", { name: `1. ${firstLesson}`, exact: true });
      const originalSecond = outline.getByRole("button", { name: `2. ${secondLesson}`, exact: true });
      await originalFirst.click();
      await expect(page.getByLabel("Lesson title", { exact: true })).toHaveValue(firstLesson);
      await originalSecond.click();
      await expect(page.getByLabel("Lesson title", { exact: true })).toBeFocused();

      const reorder = outline.getByRole("button", { name: `Reorder ${secondLesson}`, exact: true });
      await reorder.press("Space");
      await reorder.press("ArrowUp");
      await reorder.press("Escape");
      await expect(originalSecond).toBeVisible();
      await expect(reorder).toBeFocused();
      await reorder.click();
      await outline.getByRole("button", { name: `Place ${secondLesson} at position 1`, exact: true }).click();
      await expect(outline.getByRole("button", { name: `1. ${secondLesson}`, exact: true })).toBeVisible();
      await reorder.press("Space");
      await reorder.press("ArrowDown");
      await reorder.press("Space");
      await expect(originalSecond).toBeVisible();

      const draggingCard = originalSecond.locator("xpath=..");
      const from = await originalSecond.boundingBox();
      const to = await originalFirst.boundingBox();
      if (!from || !to) throw new Error("Expected both lesson cards to be visible.");
      const neighbour = originalFirst.locator("xpath=..");
      await page.clock.install();
      await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1_000));
      try {
        await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
        await page.mouse.down();
        await page.mouse.move(to.x + to.width / 2, to.y + to.height / 4);
        await expect(draggingCard).toHaveAttribute("data-dragging", "true");
        await expect(neighbour).toHaveAttribute("style", /translateY/);
        await page.mouse.up();
      } finally {
        await page.clock.resume();
      }
      await expect(outline.getByRole("button", { name: `1. ${secondLesson}`, exact: true })).toBeVisible();
      await expect(page.getByLabel("Lesson title", { exact: true })).toHaveValue(secondLesson);
      await saveDraft(page);
      await page.reload();
      await expect(page.getByRole("button", { name: `1. ${secondLesson}`, exact: true })).toBeVisible();
      const previewButton = page.getByRole("button", { name: "Preview as student", exact: true });
      await previewButton.click();
      const preview = page.getByRole("region", { name: "Student preview", exact: true });
      await expect(preview.getByRole("heading", { name: originalHeading, exact: true })).toBeVisible();
      await expect(preview.getByRole("region", { name: "Code block", exact: true }).locator("code"))
        .toHaveJSProperty("textContent", code + "\n");
      await expect(preview.getByRole("cell", { name: "O(log n)", exact: true })).toBeVisible();
      await preview.getByRole("button", { name: "Next lesson", exact: true }).click();
      await expect(preview.getByRole("heading", { name: "First lesson", exact: true })).toBeVisible();
      await expect(preview.locator("ol > li")).toHaveText(["Arrange", "Assert"]);
      await preview.getByRole("button", { name: "Back to editor", exact: true }).click();
      await expect(previewButton).toBeFocused();
      await page.getByRole("tab", { name: "Review", exact: true }).click();
      const review = page.getByRole("tabpanel", { name: "Review" });
      const required = review.getByLabel("Required or optional", { exact: true });
      await expect(required).toHaveCount(2);
      await required.nth(0).selectOption("true");
      await required.nth(1).selectOption("false");
      await saveDraft(page);
    });

    await test.step("Save mixed question types, policy and protected answer keys", async () => {
      await page.getByRole("tab", { name: "Assessments", exact: true }).click();
      const assessment = page.getByRole("tabpanel", { name: "Assessments" });
      const addAssessment = assessment.getByRole("button", { name: "Add assessment", exact: true });
      await addAssessment.click();
      expect(await owner.client.from("assessment_versions").select("id").eq("course_version_id", originalVersionId))
        .toMatchObject({ error: null, data: [] });
      await assessment.getByRole("button", { name: "Delete assessment draft", exact: true }).click();
      const assessmentDeletion = page.getByRole("dialog", { name: "Delete assessment draft “Untitled assessment”?", exact: true });
      await assessmentDeletion.getByRole("button", { name: "Delete assessment draft", exact: true }).click();
      await expect(assessmentDeletion).toBeHidden();
      await assessment.getByRole("button", { name: "Add assessment", exact: true }).click();
      await assessment.getByLabel("Assessment title", { exact: true }).fill("Review the draft");
      await assessment.getByLabel("Question prompt", { exact: true }).fill(authoredPrompt);
      await assessment.getByLabel("Option 1", { exact: true }).fill(authoredOption);
      await assessment.getByLabel("Option 2", { exact: true }).fill("A substitute for source code");
      await assessment.getByLabel("Correct option", { exact: true }).selectOption("one");
      await assessment.getByLabel("Explanation", { exact: true }).fill(authoredExplanation);
      await assessment.getByRole("group", { name: "Topics", exact: true })
        .getByRole("checkbox", { name: `${runId}-authoring-topic`, exact: true }).check();
      await assessment.getByRole("group", { name: "Lesson references", exact: true })
        .getByRole("checkbox", { name: secondLesson, exact: true }).check();

      const questionOutline = await openEditorCompanion(assessment, "Question outline");
      await questionOutline.getByRole("button", { name: "Add question", exact: true }).click();
      await assessment.getByLabel("Question type", { exact: true }).selectOption("true_false");
      await assessment.getByLabel("Question prompt", { exact: true }).fill(secondPrompt);
      await expect(assessment.getByText(/Missing fields:.*correct/i)).toBeVisible();
      await assessment.getByLabel("Correct option", { exact: true }).selectOption({ label: "True" });
      await assessment.getByLabel("Explanation", { exact: true }).fill("\t \n");
      await assessment.getByLabel("Passing percentage", { exact: true }).fill("75");
      await assessment.getByLabel("Attempt limit", { exact: true }).fill("2");
      await assessment.getByLabel("Feedback timing", { exact: true }).selectOption("immediate");
      await assessment.getByLabel("Required or optional", { exact: true }).selectOption("true");
      await assessment.getByRole("button", { name: "Move up: Question 2", exact: true }).click();
      await saveDraft(page);

      await page.reload();
      await page.getByRole("tab", { name: "Lessons", exact: true }).click();
      const lessons = page.getByRole("tabpanel", { name: "Lessons" });
      const lessonOutline = await openEditorCompanion(lessons, "Lesson outline");
      await lessonOutline.getByRole("button", { name: new RegExp(`^\\d+\\. ${secondLesson}$`) }).click();
      await openEditorCompanion(lessons, "Lesson outline");
      await expect(lessonOutline.getByRole("button", { name: `Remove lesson: ${secondLesson}`, exact: true })).toBeDisabled();
      await lessons.getByRole("button", { name: new RegExp(`Review the draft.*${firstPrompt.slice(0, -1)}`) }).click();
      await expect.soft(assessment.getByLabel("Question prompt", { exact: true })).toHaveValue(authoredPrompt);
      await expect.soft(assessment.getByLabel("Option 1", { exact: true })).toHaveValue(authoredOption);
      await expect.soft(assessment.getByLabel("Explanation", { exact: true })).toHaveValue(authoredExplanation);
      await expect(assessment.getByRole("group", { name: "Topics", exact: true })
        .getByRole("checkbox", { name: `${runId}-authoring-topic`, exact: true })).toBeChecked();
      await assessment.getByRole("button", { name: "Confirm assessment review", exact: true }).click();
      await expect(page.getByRole("status").filter({ hasText: "Assessment review confirmed." })).toBeVisible();
      await page.getByRole("tab", { name: "Review", exact: true }).click();
      await publishDraft(page);
    });

    const published = await owner.client.from("course_versions").select("course_id")
      .eq("id", originalVersionId).single();
    if (published.error) throw new Error("Could not retrieve the published fixture course identity.");
    const courseId = published.data.course_id;
    const mapped = await owner.client.from("question_topics").select("question_id").eq("topic_id", topic);
    expect(mapped).toMatchObject({ error: null, data: [{ question_id: expect.any(String) }] });
    const savedAssessment = await owner.client.from("assessment_versions").select("id")
      .eq("course_version_id", originalVersionId).single();
    if (savedAssessment.error) throw new Error("Could not read the saved assessment.");
    expect(await owner.client.rpc("assessment_author_keys", { p_version_id: savedAssessment.data.id })).toMatchObject({
      error: null, data: expect.arrayContaining([
        expect.objectContaining({ explanation: authoredExplanation }),
        expect.objectContaining({ explanation: null }),
      ]),
    });

    const originalContext = await browser.newContext({ baseURL });
    const newContext = await browser.newContext({ baseURL });
    try {
      const originalPage = await originalContext.newPage();
      const newPage = await newContext.newPage();
      async function enroll(studentPage: Page, email: string) {
        await signIn(studentPage, email, password, "student");
        await studentPage.goto(`/student/courses/${courseId}`);
        await studentPage.getByRole("button", { name: "Enroll", exact: true }).click();
      }
      await enroll(originalPage, original.email);
      await expect(originalPage.getByRole("heading", { name: originalHeading, exact: true })).toBeVisible({ timeout: 15_000 });

      await test.step("Refuse stale deletion and delete the latest revision while the original stays published", async () => {
        await page.getByRole("button", { name: "Edit as new draft", exact: true }).click();
        await expect(page.getByRole("link", { name: "Live version 1", exact: true })).toBeVisible();
        await expect(page.getByText("Draft · Version 2", { exact: true })).toBeVisible();
        const deletedEditor = new URL(page.url()).pathname;
        await page.getByRole("link", { name: "Home", exact: true }).click();
        const row = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
        await expect(row).toHaveCount(1);
        await expect(row.getByText("Published · Revision in progress", { exact: true })).toBeVisible();
        await expect(row.getByRole("link", { name: "Resume revision", exact: true })).toHaveAttribute("href", deletedEditor);
        await row.getByLabel(`Actions for ${title}`, { exact: true }).click();
        await row.getByRole("button", { name: "Delete draft", exact: true }).click();
        const confirmation = page.getByRole("dialog", { name: `Delete draft “${title}”?`, exact: true });
        await expect(confirmation.getByText("The published course will stay available and students will keep their progress.")).toBeVisible();
        await expect(confirmation.getByRole("button", { name: "Cancel", exact: true })).toBeFocused();
        const draftId = deletedEditor.split("/").at(-1);
        if (!draftId) throw new Error("The copied draft did not have a course version.");
        const attached = await owner.client.from("assessment_versions").select("id, draft_revision")
          .eq("course_version_id", draftId).single();
        if (attached.error) throw new Error("Could not retrieve the copied assessment.");
        const concurrentEdit = await owner.client.rpc("save_assessment_draft", {
          p_version_id: attached.data.id,
          p_expected_revision: attached.data.draft_revision,
          p_changes: { title: "Saved in another session" },
        });
        expect(concurrentEdit.error).toBeNull();
        await confirmation.getByRole("button", { name: "Delete draft", exact: true }).click();
        await expect(confirmation.getByRole("alert").filter({ hasText: /draft has changed/i })).toBeVisible();
        await confirmation.getByRole("button", { name: "Discard unsaved changes and reload", exact: true }).click();
        await row.getByLabel(`Actions for ${title}`, { exact: true }).click();
        await row.getByRole("button", { name: "Delete draft", exact: true }).click();
        await confirmation.getByRole("button", { name: "Delete draft", exact: true }).click();
        await expect(row.getByRole("link", { name: "View course", exact: true })).toHaveAttribute("href", firstEditor);
        await page.goto(deletedEditor);
        await expect(page.getByRole("heading", { name: "404", exact: true })).toBeVisible();
        await page.goto(firstEditor);
      });

      await test.step("Publish the replacement while earlier students keep lesson content", async () => {
        await page.getByRole("button", { name: "Edit as new draft", exact: true }).click();
        const editor = page.getByRole("textbox", { name: "Lesson content", exact: true });
        await expect(editor.getByRole("heading", { name: originalHeading, exact: true })).toBeVisible();
        await editor.fill("");
        await pasteLessonHtml(editor, `<h2>${revisedHeading}</h2><p>The new course version.</p>`);
        await saveDraft(page);
        await page.getByRole("tab", { name: "Assessments", exact: true }).click();
        await page.getByRole("button", { name: "Confirm assessment review", exact: true }).click();
        await expect(page.getByRole("status").filter({ hasText: "Assessment review confirmed." })).toBeVisible();
        await page.getByRole("tab", { name: "Review", exact: true }).click();
        await publishDraft(page);
        await enroll(newPage, newlyEnrolled.email);
        await expect(newPage.getByRole("heading", { name: revisedHeading, exact: true })).toBeVisible();
        await originalPage.reload();
        await expect(originalPage.getByRole("heading", { name: originalHeading, exact: true })).toBeVisible();
      });
    } finally {
      const close = await Promise.allSettled([originalContext.close(), newContext.close()]);
      for (const result of close) if (result.status === "rejected") throw result.reason;
    }

    await test.step("Keep unsaved input after a stale save, then cancel and confirm deletion of an unpublished draft", async () => {
      await page.getByRole("link", { name: "Home", exact: true }).click();
      const disposable = `${runId}-Unpublished draft`;
      await createSavedCourse(page, disposable);
      await expect(page).toHaveURL(/\/professor\/courses\/[0-9a-f-]{36}$/);
      await page.getByRole("button", { name: "Edit course details" }).click();
      const titleInput = page.getByLabel("Course title", { exact: true });
      const unsavedTitle = "Local unsaved course title";
      await titleInput.fill(unsavedTitle);
      const disposableId = new URL(page.url()).pathname.split("/").at(-1);
      if (!disposableId) throw new Error("The disposable draft did not have a course version.");
      await page.getByRole("button", { name: "Apply changes" }).click();
      const baseline = await owner.client.from("course_versions").select("draft_revision").eq("id", disposableId).single();
      if (baseline.error) throw baseline.error;
      const savedElsewhere = await owner.client.rpc("save_course_draft", {
        p_version_id: disposableId, p_expected_revision: baseline.data.draft_revision, p_changes: { title: disposable },
      });
      expect(savedElsewhere.error).toBeNull();
      await page.getByRole("tab", { name: "Review", exact: true }).click();
      await page.getByRole("button", { name: "Save draft", exact: true }).click();
      const staleFeedback = page.getByRole("alert").filter({ hasText: /draft has changed/i });
      await expect(staleFeedback).toBeVisible();
      await page.getByRole("button", { name: "Edit course details" }).click();
      await expect(titleInput).toHaveValue(unsavedTitle);
      await page.getByRole("button", { name: "Cancel", exact: true }).click();
      await page.getByRole("button", { name: "Discard unsaved changes and reload", exact: true }).click();
      await page.getByRole("button", { name: "Edit course details" }).click();
      await expect(titleInput).toHaveValue(disposable);
      await page.getByRole("button", { name: "Cancel", exact: true }).click();
      await page.getByRole("link", { name: "Home", exact: true }).click();
      const row = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: disposable, exact: true }) });
      await row.getByLabel(`Actions for ${disposable}`, { exact: true }).click();
      await row.getByRole("button", { name: "Delete draft", exact: true }).click();
      const confirmation = page.getByRole("dialog", { name: `Delete draft “${disposable}”?`, exact: true });
      await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(row.getByRole("link", { name: "Continue draft", exact: true })).toBeVisible();
      await row.getByRole("button", { name: "Delete draft", exact: true }).click();
      await confirmation.getByRole("button", { name: "Delete draft", exact: true }).click();
      await expect(row).toHaveCount(0);
    });

    await expectAccessiblePage(page);
  });
});

test("FR-COURSE-06 keeps the compact checklist and working policies available across sections", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 390, height: 800 });
  await withCourseAuthoringFixtures(async ({ runId, owner, password }) => {
    await signIn(page, owner.email, password, "professor");
    await createSavedCourse(page, `${runId}-Assessment checklist`);
    await expect(page).toHaveURL(/\/professor\/courses\/[0-9a-f-]{36}$/);

    const lessons = page.getByRole("tabpanel", { name: "Lessons", exact: true });
    const lessonDisclosure = lessons.getByRole("button", { name: "Lesson outline · 0 lessons", exact: true });
    await lessons.getByRole("button", { name: "Import teaching materials", exact: true }).press("Enter");
    await expect(page.getByRole("tabpanel", { name: "Upload and extract text" })).toBeFocused();
    const lessonTab = page.getByRole("tab", { name: "Lessons", exact: true });
    await lessonTab.press("Enter");
    await expect(lessonTab).toBeFocused();
    await lessonDisclosure.press("Enter");
    await lessons.getByRole("button", { name: "Add lesson", exact: true }).press("Enter");
    const lessonTitle = lessons.getByLabel("Lesson title", { exact: true });
    await expect(lessonTitle).toBeFocused();
    await expect(lessons.getByRole("button", { name: "Lesson outline · 1 lesson", exact: true })).toHaveAttribute("aria-expanded", "false");
    await lessonTitle.fill("Tracing simple loops");
    await saveDraft(page);

    await page.getByRole("tab", { name: "Assessments", exact: true }).click();
    const assessments = page.getByRole("tabpanel", { name: "Assessments", exact: true });
    const addAssessment = assessments.getByRole("button", { name: "Add assessment", exact: true });

    const title = assessments.getByLabel("Assessment title", { exact: true });
    const prompt = assessments.getByLabel("Question prompt", { exact: true });

    await addAssessment.click();
    await expect(assessments.getByRole("region", { name: "Question outline", exact: true })).toBeVisible();
    await title.fill("Loop trace");
    await prompt.fill("What value ends the loop?");
    const outline = await openEditorCompanion(assessments, "Question outline");
    await expect(outline.getByRole("button", { name: "1. What value ends the loop?", exact: true }))
      .toHaveAccessibleDescription("Missing fields");
    const questionHeading = assessments.locator("#question-editor-heading");
    await questionHeading.evaluate((heading) => {
      heading.addEventListener("focus", () => { heading.dataset.labelAtFocus = heading.textContent; }, { once: true });
    });
    await outline.getByRole("button", { name: "Add question", exact: true }).press("Enter");
    await expect(questionHeading).toHaveAttribute("data-label-at-focus", "Question 2");
    await expect(assessments.getByRole("heading", { name: "Question 2", exact: true })).toBeFocused();
    await outline.getByRole("button", { name: "Move up: Question 2", exact: true }).press("Enter");
    await expect(outline.getByRole("button", { name: "Move down: Question 1", exact: true })).toBeFocused();
    await saveDraft(page);

    await addAssessment.click();
    await expect(assessments.getByRole("region", { name: "Question outline", exact: true })).toBeVisible();
    await title.fill("Loop conditions");
    await saveDraft(page);
    await expect(addAssessment).toBeEnabled();
    await page.getByRole("tab", { name: "Review", exact: true }).click();

    const review = page.getByRole("tabpanel", { name: "Review", exact: true });
    const requirement = review.getByLabel("Required or optional", { exact: true });
    await requirement.selectOption("true");
    const checklist = await openEditorCompanion(review, "Publication checklist");
    const rows = checklist.getByRole("listitem");
    await expect(rows).toHaveCount(8);
    const completed = await checklist.getByText(/^Complete(?: · .+)?$/).count();
    const checklistToggle = review.getByRole("button", { name: `Publication checklist · ${completed} of 8 complete`, exact: true });
    await expect(checklistToggle).toHaveAttribute("aria-expanded", "true");
    await checklistToggle.press("Enter");
    await page.setViewportSize({ width: 1280, height: 800 });
    const policy = rows.filter({ hasText: "Loop trace" }).getByRole("button", { name: "Set assessment policies", exact: true });
    await policy.press("Enter");

    await expect(page.getByRole("dialog", { name: "Unsaved changes" })).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 800 });
    await expect(assessments.getByText("Assessment policies", { exact: true })).toBeFocused();
    await expect(title).toHaveValue("Loop trace");
    await expect(outline).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
});
