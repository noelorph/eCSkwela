import { expect, test, type Page, type Request, type Route } from "@playwright/test";
import { expectAccessiblePage } from "../support/accessibility";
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
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Draft saved." })).toBeVisible();
}

async function publishDraft(page: Page): Promise<void> {
  const review = page.getByRole("tabpanel", { name: "Review" });
  await review.getByRole("button", { name: "Confirm course review", exact: true }).click();
  const publish = review.getByRole("button", { name: "Publish", exact: true });
  await expect(publish).toBeEnabled();
  await publish.click();
  await expect(page.getByRole("heading", { name: "Published course", exact: true })).toBeVisible();
}

async function chooseCourseFormat(page: Page, format: "Text" | "Video"): Promise<void> {
  await page.getByRole("button", { name: "Create course", exact: true }).click();
  await page.getByRole("dialog", { name: "Choose course format" }).getByRole("button", { name: format, exact: true }).click();
}

async function loseCourseCreationResponse(page: Page): Promise<void> {
  const workspaceUrl = page.url();
  const isAction = (request: Request) =>
    request.method() === "POST" && Boolean(request.headers()["next-action"]);
  const loseResponse = async (route: Route) => {
    if (!isAction(route.request())) return route.fallback();
    const response = await route.fetch();
    expect(response.ok()).toBe(true);
    await route.abort("failed");
  };
  await page.route(workspaceUrl, loseResponse);
  try {
    await Promise.all([
      page.waitForEvent("requestfailed", (request) => request.url() === workspaceUrl && isAction(request)),
      chooseCourseFormat(page, "Text"),
    ]);
  } finally {
    await page.unroute(workspaceUrl, loseResponse);
  }
}

test("FR-COURSE-01 and NFR-MAINT-03 reopen the same course draft after a lost creation response", async ({ page }) => {
  test.setTimeout(180_000);
  await withCourseAuthoringFixtures(async ({ owner, password }) => {
    await signIn(page, owner.email, password, "professor");
    const savedVersions = () => owner.client.from("course_versions").select("id, format");
    await loseCourseCreationResponse(page);
    const committed = await savedVersions().single();
    expect(committed).toMatchObject({ error: null, data: { id: expect.any(String), format: "text" } });
    const originalId = committed.data?.id;

    await page.reload();
    await chooseCourseFormat(page, "Video");
    await expect(page).toHaveURL(/\/professor\/courses\/[0-9a-f-]{36}$/);
    const videoId = new URL(page.url()).pathname.split("/").at(-1);
    expect(videoId).not.toBe(originalId);
    await page.getByRole("link", { name: "Your courses", exact: true }).click();
    await chooseCourseFormat(page, "Text");
    await expect(page).toHaveURL(/\/professor\/courses\/[0-9a-f-]{36}$/);
    expect(new URL(page.url()).pathname.split("/").at(-1)).toBe(originalId);
    expect(await savedVersions().order("format")).toMatchObject({
      error: null, data: [{ id: originalId, format: "text" }, { id: videoId, format: "video" }],
    });

    await page.getByRole("link", { name: "Your courses", exact: true }).click();
    await chooseCourseFormat(page, "Text");
    await expect(page).toHaveURL(/\/professor\/courses\/[0-9a-f-]{36}$/);
    expect(new URL(page.url()).pathname.split("/").at(-1)).not.toBe(originalId);
    expect((await savedVersions()).data).toHaveLength(3);
  });
});

test("FR-COURSE-01 and NFR-MAINT-03 create a new course after recovery when removing the saved request fails", async ({ page }) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => {
    const removeItem = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function (key) {
      if (this === window.sessionStorage && key.startsWith("ecskwela:course-creation:")) {
        throw new DOMException("Storage could not remove the key", "SecurityError");
      }
      return removeItem.call(this, key);
    };
  });
  await withCourseAuthoringFixtures(async ({ owner, password }) => {
    await signIn(page, owner.email, password, "professor");
    await loseCourseCreationResponse(page);
    const dialog = page.getByRole("dialog", { name: "Choose course format" });
    const alert = dialog.getByRole("alert");
    await expect(alert).toBeFocused();

    const committed = await owner.client.from("course_versions").select("id, draft_revision").single();
    if (committed.error) throw new Error("Could not find the committed draft.");
    expect(await owner.client.rpc("delete_course_draft", {
      p_version_id: committed.data.id,
      p_expected_revision: committed.data.draft_revision,
      p_expected_assessment_revisions: {},
    })).toMatchObject({ error: null });

    const text = dialog.getByRole("button", { name: "Text", exact: true });
    await text.click();
    await expect(alert).toHaveText(/choose a format to start a new draft/i);
    await expect(alert).toBeFocused();
    expect(await owner.client.from("course_versions").select("id")).toMatchObject({ error: null, data: [] });

    await text.click();
    await expect(page).toHaveURL(/\/professor\/courses\/[0-9a-f-]{36}$/);
    expect(new URL(page.url()).pathname.split("/").at(-1)).not.toBe(committed.data.id);
    expect((await owner.client.from("course_versions").select("id")).data).toHaveLength(1);
  });
});

test("FR-COURSE-01 and NFR-MAINT-03 wait for browser storage before creating a course", async ({ page }) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (this === window.sessionStorage && key.startsWith("ecskwela:course-creation:") &&
          this.getItem("allow-course-storage") !== "yes") {
        throw new DOMException("Storage is full", "QuotaExceededError");
      }
      return setItem.call(this, key, value);
    };
  });
  await withCourseAuthoringFixtures(async ({ owner, password }) => {
    await signIn(page, owner.email, password, "professor");
    await chooseCourseFormat(page, "Text");
    const dialog = page.getByRole("dialog", { name: "Choose course format" });
    const alert = dialog.getByRole("alert");
    await expect(alert.or(page.getByRole("heading", { name: "Untitled course", exact: true }))).toBeVisible();
    expect(await owner.client.from("course_versions").select("id")).toMatchObject({ error: null, data: [] });
    await expect(alert).toHaveText(/allow browser session storage or free up space/i);
    await expect(alert).toBeFocused();

    await page.evaluate(() => sessionStorage.setItem("allow-course-storage", "yes"));
    await dialog.getByRole("button", { name: "Text", exact: true }).click();
    await expect(page).toHaveURL(/\/professor\/courses\/[0-9a-f-]{36}$/);
    expect((await owner.client.from("course_versions").select("id")).data).toHaveLength(1);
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
    await page.getByRole("button", { name: "Create course", exact: true }).click();
    await page.getByRole("dialog", { name: "Choose course format" }).getByRole("button", { name: "Text", exact: true }).click();
    await expect(page).toHaveURL(/\/professor\/courses\/[0-9a-f-]{36}$/);
    const firstEditor = new URL(page.url()).pathname;
    const originalVersionId = firstEditor.split("/").at(-1);
    if (!originalVersionId) throw new Error("The draft did not have a course version.");

    await test.step("Save an incomplete draft from the tab prompt and reopen it", async () => {
      await page.getByLabel("Course title", { exact: true }).fill(title);
      await page.getByLabel("Lesson title", { exact: true }).fill(firstLesson);
      await page.getByRole("tab", { name: "Review", exact: true }).click();
      const dialog = page.getByRole("dialog", { name: "Unsaved changes", exact: true });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("button", { name: "Stay here", exact: true })).toBeFocused();
      await dialog.getByRole("button", { name: "Stay here", exact: true }).click();
      await expect(page.getByLabel("Lesson title", { exact: true })).toHaveValue(firstLesson);
      await page.getByRole("tab", { name: "Review", exact: true }).click();
      await dialog.getByRole("button", { name: "Save and switch", exact: true }).click();
      const review = page.getByRole("tabpanel", { name: "Review" });
      await expect(review).toBeVisible();
      await expect(review.getByRole("button", { name: "Publish", exact: true })).toBeDisabled();

      await page.getByRole("link", { name: "Your courses", exact: true }).click();
      const row = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
      await expect(row.getByText("Draft", { exact: true })).toBeVisible();
      await row.getByRole("link", { name: "Continue draft", exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`${firstEditor}$`));
      await page.getByRole("tab", { name: "Lessons", exact: true }).click();
      await expect(page.getByLabel("Lesson title", { exact: true })).toHaveValue(firstLesson);
      await expect(page.getByLabel("Lesson Markdown", { exact: true })).toHaveValue("");
      await page.getByLabel("Course summary", { exact: true }).fill("Discard this temporary change.");
      await page.getByRole("tab", { name: "Assessments", exact: true }).click();
      await dialog.getByRole("button", { name: "Discard and switch", exact: true }).click();
      await page.getByRole("tab", { name: "Lessons", exact: true }).click();
      await expect(page.getByLabel("Course summary", { exact: true })).toHaveValue("");
    });

    await test.step("Reorder two lessons and complete requirements from Review", async () => {
      await page.getByLabel("Course summary", { exact: true }).fill("Study foundations and put them into practice.");
      await page.getByLabel("Lesson Markdown", { exact: true }).fill("## First lesson\n\nA **tested fix**.");
      await page.getByRole("button", { name: "Add lesson", exact: true }).click();
      await page.getByLabel("Lesson title", { exact: true }).fill(secondLesson);
      await page.getByLabel("Lesson Markdown", { exact: true }).fill(`## ${originalHeading}\n\n<b>Raw HTML sample</b>`);
      await expect(page.getByRole("heading", { name: originalHeading, exact: true })).toBeVisible();
      await expect(page.locator("main b", { hasText: "Raw HTML sample" })).toHaveCount(0);
      await page.getByRole("button", { name: `Move up: ${secondLesson}`, exact: true }).click();
      await saveDraft(page);
      await page.reload();
      await expect(page.getByRole("button", { name: `1. ${secondLesson}`, exact: true })).toBeVisible();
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
      const editorUrl = page.url();
      let interceptedCreate = false;
      const loseCreateResponse = async (route: Route) => {
        const request = route.request();
        if (interceptedCreate || request.method() !== "POST" || !request.headers()["next-action"]) {
          return route.fallback();
        }
        interceptedCreate = true;
        const completed = await route.fetch();
        expect(completed.ok()).toBe(true);
        await route.abort("failed");
      };
      await page.route(editorUrl, loseCreateResponse);
      try {
        await addAssessment.click();
        await expect(page.getByText("Assessment creation could not be confirmed. Try again to recover the draft.")).toBeVisible();
      } finally {
        await page.unroute(editorUrl, loseCreateResponse);
      }
      const created = await owner.client.from("assessment_versions").select("id").eq("course_version_id", originalVersionId).single();
      expect(created).toMatchObject({ error: null, data: { id: expect.any(String) } });
      const current = await owner.client.from("course_versions").select("draft_revision").eq("id", originalVersionId).single();
      if (current.error) throw new Error("Could not retrieve the course draft revision.");
      expect((await owner.client.rpc("save_course_draft", {
        p_version_id: originalVersionId, p_expected_revision: current.data.draft_revision,
        p_changes: { summary: "Study foundations and put them into practice." },
      })).error).toBeNull();

      await page.reload();
      await page.getByRole("tab", { name: "Assessments", exact: true }).click();
      await addAssessment.click();
      await expect(page.getByRole("status").filter({ hasText: "Assessment draft added." })).toBeVisible();
      expect(await owner.client.from("assessment_versions").select("id").eq("course_version_id", originalVersionId))
        .toMatchObject({ error: null, data: [created.data] });
      await assessment.getByRole("button", { name: "Delete assessment draft", exact: true }).click();
      const assessmentDeletion = page.getByRole("dialog", { name: "Delete assessment draft “Untitled assessment”?", exact: true });
      await assessmentDeletion.getByRole("button", { name: "Delete assessment draft", exact: true }).click();
      await expect(page.getByRole("status").filter({ hasText: "Assessment draft deleted." })).toBeVisible();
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

      await assessment.getByRole("button", { name: "Add question", exact: true }).click();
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
      await assessment.getByRole("button", { name: "Save assessment", exact: true }).click();
      await expect(page.getByRole("status").filter({ hasText: "Assessment saved." })).toBeVisible();

      await page.reload();
      await page.getByRole("tab", { name: "Lessons", exact: true }).click();
      const lessons = page.getByRole("tabpanel", { name: "Lessons" });
      await expect(lessons.getByRole("button", { name: `Remove lesson: ${secondLesson}`, exact: true })).toBeDisabled();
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
      await expect(originalPage.getByRole("heading", { name: originalHeading, exact: true })).toBeVisible();

      await test.step("Refuse stale deletion and delete the latest revision while the original stays published", async () => {
        await page.getByRole("button", { name: "Edit as new draft", exact: true }).click();
        await expect(page.getByRole("link", { name: "Live version 1", exact: true })).toBeVisible();
        await expect(page.getByText("Draft · Version 2", { exact: true })).toBeVisible();
        const deletedEditor = new URL(page.url()).pathname;
        await page.getByRole("link", { name: "Your courses", exact: true }).click();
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
        await expect(confirmation.getByRole("alert")).toHaveText(/This draft has changed/);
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
        await expect(page.getByLabel("Lesson Markdown", { exact: true })).toHaveValue(new RegExp(originalHeading));
        await page.getByLabel("Lesson Markdown", { exact: true }).fill(`## ${revisedHeading}\n\nThe new course version.`);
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
      await page.getByRole("link", { name: "Your courses", exact: true }).click();
      await page.getByRole("button", { name: "Create course", exact: true }).click();
      await page.getByRole("dialog", { name: "Choose course format" }).getByRole("button", { name: "Text", exact: true }).click();
      await expect(page).toHaveURL(/\/professor\/courses\/[0-9a-f-]{36}$/);
      const disposable = `${runId}-Unpublished draft`;
      const titleInput = page.getByLabel("Course title", { exact: true });
      const unsavedTitle = "Local unsaved course title";
      await titleInput.fill(unsavedTitle);
      const disposableId = new URL(page.url()).pathname.split("/").at(-1);
      if (!disposableId) throw new Error("The disposable draft did not have a course version.");
      const savedElsewhere = await owner.client.rpc("save_course_draft", {
        p_version_id: disposableId, p_expected_revision: 1, p_changes: { title: disposable },
      });
      expect(savedElsewhere.error).toBeNull();
      await page.getByRole("tab", { name: "Review", exact: true }).click();
      const switchDialog = page.getByRole("dialog", { name: "Unsaved changes", exact: true });
      await switchDialog.getByRole("button", { name: "Save and switch", exact: true }).click();
      const staleFeedback = page.getByRole("alert").filter({ hasText: "This draft has changed" });
      await expect(staleFeedback).toBeFocused();
      await expect(page.getByRole("tab", { name: "Lessons", exact: true })).toHaveAttribute("aria-selected", "true");
      await expect(titleInput).toHaveValue(unsavedTitle);
      await page.getByRole("button", { name: "Discard unsaved changes and reload", exact: true }).click();
      await expect(titleInput).toHaveValue(disposable);
      await page.getByRole("link", { name: "Your courses", exact: true }).click();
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
