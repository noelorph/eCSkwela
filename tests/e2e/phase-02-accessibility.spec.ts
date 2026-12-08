import { assessmentActionMessages, observeBrowserAction } from "../support/observe-browser-action";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { z } from "zod";
import { expectAccessiblePage, expectControlAtDoubleZoom } from "../support/accessibility";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { fixtureRow, publishDiagnosticFixture, publishStudentCourse } from "../support/student-learning-fixtures";

test.use({
  actionTimeout: 15_000,
  navigationTimeout: 15_000,
  viewport: { width: 320, height: 760 },
  reducedMotion: "reduce",
  trace: "off",
  screenshot: "off",
  video: "off",
});
test.describe.configure({ timeout: 240_000 });

async function signIn(page: Page, email: string, password: string, role: "professor" | "student"): Promise<void> {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${role}$`));
  await expect(page.getByRole("heading", { level: 1, name: /^(Professor|Student) home$/ })).toBeFocused();
}

async function expectResponsiveAccessibility(page: Page, control: Locator): Promise<void> {
  await expect(control).toBeVisible();
  await expect.poll(() => page.evaluate(
    () => innerWidth === 320 && document.documentElement.scrollWidth <= document.documentElement.clientWidth,
  )).toBe(true);
  await expectAccessiblePage(page);
  await expectControlAtDoubleZoom(page, control);
}

test("NFR-UX-01 professor edits a draft and handles validation, conflict and confirmation with a keyboard", async ({ page }) => {
  await withCourseAuthoringFixtures(async ({ runId, password, owner }) => {
    const title = `${runId} Accessibility fixture for practical software testing and dependable program behaviour`;
    const courseTabs = page.getByRole("tablist", { name: "Course editor" });
    const lessons = courseTabs.getByRole("tab", { name: "Lessons", exact: true });
    const assessments = courseTabs.getByRole("tab", { name: "Assessments", exact: true });
    const review = courseTabs.getByRole("tab", { name: "Review", exact: true });
    const titleInput = page.getByLabel("Course title", { exact: true });
    const saveDraft = page.getByRole("button", { name: "Save draft", exact: true });

    await signIn(page, owner.email, password, "professor");
    await page.getByRole("button", { name: "Create course", exact: true }).press("Enter");
    await page.getByRole("dialog", { name: "Choose course format" }).getByRole("button", { name: "Text", exact: true }).press("Enter");
    await expect(page).toHaveURL(/\/professor\/courses\/[0-9a-f-]{36}$/);
    const versionId = z.uuid().parse(new URL(page.url()).pathname.split("/").at(-1));

    await test.step("Write and preview a long Markdown lesson with a keyboard at 320px and 200% zoom", async () => {
      await expect(page.getByRole("heading", { level: 1, name: "Untitled course" })).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(lessons).toBeFocused();
      await expect(lessons).toHaveCSS("outline-style", "solid");
      await titleInput.fill(title);
      await page.getByRole("button", { name: "Add lesson", exact: true }).press("Enter");
      await page.getByLabel("Lesson title", { exact: true }).fill("Checking how a program behaves when it receives an unexpected input");
      await page.getByLabel("Lesson Markdown", { exact: true }).fill(
        `Use this long line to check the scrollable code preview.\n\n\`\`\`ts\n${"const fixture = verifyProgramBehaviour(); ".repeat(12)}\n\`\`\``,
      );

      const markdownTabs = page.getByRole("tablist", { name: "Lesson Markdown editor" });
      const preview = markdownTabs.getByRole("tab", { name: "Preview", exact: true });
      await markdownTabs.getByRole("tab", { name: "Write", exact: true }).press("ArrowRight");
      await expect(preview).toBeFocused();
      await expect(preview).toHaveAttribute("aria-selected", "true");
      await page.keyboard.press("Tab");
      const previewPanel = page.getByRole("tabpanel", { name: "Preview", exact: true });
      await expect(previewPanel).toBeFocused();
      await page.keyboard.press("Tab");
      const code = previewPanel.getByRole("region", { name: "Code block", exact: true });
      await expect(code).toBeFocused();
      expect(await code.evaluate(({ clientWidth, scrollWidth }) => scrollWidth > clientWidth)).toBe(true);
      await expectResponsiveAccessibility(page, saveDraft);

      await saveDraft.press("Enter");
      await expect(page.getByRole("status").filter({ hasText: "Draft saved." })).toBeVisible();
    });

    await test.step("Select the Assessments tab and focus the validation alert for an invalid attempt limit", async () => {
      await lessons.press("ArrowRight");
      await expect(assessments).toBeFocused();
      await expect(lessons).toHaveAttribute("aria-selected", "true");
      await page.keyboard.press("Enter");
      const panel = page.getByRole("tabpanel", { name: "Assessments", exact: true });
      await expect(panel).toBeVisible();
      await page.keyboard.press("Tab");
      await expect(panel.getByRole("button", { name: "Add assessment", exact: true })).toBeFocused();
      const assessmentTitle = panel.getByLabel("Assessment title", { exact: true });
      await observeBrowserAction(page, "keyboard-create-assessment", async () => {
        await page.keyboard.press("Enter");
        await expect(assessmentTitle).toBeFocused();
      }, async (confirmed) => {
        const [course, savedAssessments] = await Promise.all([
          owner.client.from("course_versions").select("draft_revision").eq("id", versionId).single(),
          owner.client.from("assessment_versions").select("id, draft_revision")
            .eq("course_version_id", versionId),
        ]);
        const titleVisible = await assessmentTitle.isVisible();
        const titleFocused = titleVisible && await assessmentTitle
          .evaluate((node) => node === document.activeElement, undefined, { timeout: 250 }).catch(() => false);
        const recovery = !confirmed ? await page.evaluate((id) => {
          try {
            return JSON.parse(sessionStorage.getItem(`ecskwela:assessment-creation:${id}`) ?? "null");
          } catch {
            return null;
          }
        }, versionId).catch(() => null) : null;
        const pendingCreate = z.object({ requestKey: z.uuid(), revision: z.number().int() }).safeParse(recovery).data;
        let titleAfterReload: boolean | undefined;
        if (!confirmed && savedAssessments.data?.length) {
          try {
            await page.reload({ timeout: 5_000 });
            await assessments.click({ timeout: 2_000 });
            titleAfterReload = await assessmentTitle.isVisible();
          } catch {
            titleAfterReload = false;
          }
        }
        return {
          courseRevision: course.data?.draft_revision, courseReadError: course.error?.code,
          assessments: savedAssessments.data, assessmentReadError: savedAssessments.error?.code,
          titleVisible, titleFocused, titleAfterReload, pendingCreate,
        };
      }, { create: true, messages: assessmentActionMessages });
      await assessmentTitle.fill("Accessibility fixture assessment");
      await panel.getByLabel("Question prompt", { exact: true }).fill(
        "When a long error message is shown after a calculation, how can you reproduce the behaviour and verify that the revised program handles the same input?",
      );
      const attemptLimit = panel.getByLabel("Attempt limit", { exact: true });
      await attemptLimit.fill("0");
      const save = panel.getByRole("button", { name: "Save assessment", exact: true });
      await save.press("Enter");
      const alert = page.getByRole("alert").filter({ hasText: "Check the assessment, answer options and policy fields." });
      await expect(alert).toBeFocused();
      await expect(page.getByText(/^Reference [0-9a-f-]{36}$/)).toBeVisible();
      await expect(attemptLimit).toHaveAttribute("aria-invalid", "true");
      await expect(attemptLimit).toHaveAccessibleDescription(/Enter a whole number or unlimited\..+/);
      const questionOutline = panel.getByRole("region", { name: "Question outline", exact: true });
      await expectResponsiveAccessibility(page, questionOutline.getByRole("button", { name: /^Question 1: When/ }));
    });

    await test.step("Dismiss the unsaved-changes dialog and recover from a stale save", async () => {
      const dialog = page.getByRole("dialog", { name: "Unsaved changes", exact: true });
      const discard = dialog.getByRole("button", { name: "Discard and switch", exact: true });
      await assessments.press("Home");
      await expect(lessons).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(dialog.getByRole("button", { name: "Stay here", exact: true })).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(discard).toBeFocused();
      await expectResponsiveAccessibility(page, discard);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(lessons).toBeFocused();
      await page.keyboard.press("Enter");
      await discard.press("Enter");
      await expect(titleInput).toHaveValue(title);

      const editedTitle = "Unsaved change from the accessibility fixture";
      await titleInput.fill(editedTitle);
      const draft = fixtureRow(await owner.client.from("course_versions").select("draft_revision")
        .eq("id", versionId).single(), z.object({ draft_revision: z.number().int() }));
      const concurrentEdit = await owner.client.rpc("save_course_draft", {
        p_version_id: versionId,
        p_expected_revision: draft.draft_revision,
        p_changes: { summary: "Saved separately by the same fixture professor." },
      });
      expect(concurrentEdit.error).toBeNull();

      await lessons.press("End");
      await expect(review).toBeFocused();
      await page.keyboard.press("Enter");
      await dialog.getByRole("button", { name: "Save and switch", exact: true }).press("Enter");
      await expect(page.getByRole("alert").filter({ hasText: "This draft has changed" })).toBeFocused();
      await expect(lessons).toHaveAttribute("aria-selected", "true");
      await expect(titleInput).toHaveValue(editedTitle);
      const reload = page.getByRole("button", { name: "Discard unsaved changes and reload", exact: true });
      await expectResponsiveAccessibility(page, reload);
      await reload.press("Enter");
      await expect(titleInput).toHaveValue(title);
      await expect(page.getByRole("heading", { level: 1, name: title, exact: true })).toBeFocused();

      await lessons.press("End");
      await page.keyboard.press("Enter");
      const panel = page.getByRole("tabpanel", { name: "Review", exact: true });
      await expect(panel.getByRole("heading", { name: "Publication checklist", exact: true })).toBeVisible();
      const lessonRequirements = panel.getByRole("button", { name: "Set the lesson requirements", exact: true });
      await expectResponsiveAccessibility(page, lessonRequirements);
      await lessonRequirements.press("Enter");
      await expect(panel.getByLabel("Required or optional", { exact: true })).toBeFocused();
    });

    await test.step("Open the row actions and return focus after dismissing the named draft deletion confirmation", async () => {
      await page.getByRole("link", { name: "Your courses", exact: true }).press("Enter");
      const row = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
      const actions = row.getByLabel(`Actions for ${title}`, { exact: true });
      await actions.press("Enter");
      await expect(actions).toBeFocused();
      await page.keyboard.press("Tab");
      const remove = row.getByRole("button", { name: "Delete draft", exact: true });
      await expect(remove).toBeFocused();
      await page.keyboard.press("Enter");
      const confirmation = page.getByRole("dialog", { name: `Delete draft “${title}”?`, exact: true });
      const cancel = confirmation.getByRole("button", { name: "Cancel", exact: true });
      await expect(cancel).toBeFocused();
      await expectResponsiveAccessibility(page, cancel);
      await page.keyboard.press("Escape");
      await expect(confirmation).toBeHidden();
      await expect(remove).toBeFocused();
    });
  });
});

test("NFR-UX-01 student studies and completes a course at 320px and 200% zoom", async ({ page, browser, baseURL }) => {
  await withCourseAuthoringFixtures(async ({ runId, password, owner, createAccount }) => {
    const student = await createAccount("accessibility-learner", "student");
    const course = await publishStudentCourse(
      owner.client, `${runId} Accessibility fixture for practical software testing and dependable program behaviour`, [], { required: true },
    );
    await signIn(page, student.email, password, "student");

    await test.step("Navigate the catalogue, details and study screens with labelled actions", async () => {
      await page.getByRole("link", { name: "Browse courses", exact: true }).press("Enter");
      const catalogue = page.getByRole("navigation", { name: "Course catalogue" });
      await expect(catalogue.getByRole("link", { name: "All courses", exact: true })).toHaveAttribute("aria-current", "page");
      const details = page.getByRole("link", { name: course.title, exact: true });
      await expectResponsiveAccessibility(page, details);
      const bookmark = page.getByRole("button", { name: `Save course (${course.title})`, exact: true });
      await expectControlAtDoubleZoom(page, bookmark);
      await details.press("Enter");
      await expect(page.getByRole("heading", { name: course.title, level: 1, exact: true })).toBeFocused();
      const enroll = page.getByRole("button", { name: "Enroll", exact: true });
      await expectResponsiveAccessibility(page, enroll);
      await enroll.press("Enter");

      const firstLesson = page.getByRole("heading", { name: course.lessons[0].title, exact: true });
      await expect(firstLesson).toBeFocused();
      const complete = page.getByRole("button", { name: "Mark lesson complete", exact: true });
      await expectResponsiveAccessibility(page, complete);
      await complete.press("Enter");
      await expect(page.getByRole("status").filter({ hasText: "Lesson complete." })).toBeVisible();
      await page.getByRole("link", { name: "Next", exact: true }).press("Enter");
      await expect(page.getByRole("heading", { name: course.lessons[1].title, exact: true })).toBeFocused();
      await complete.press("Enter");
      await expect(page.getByRole("status").filter({ hasText: "Lesson complete." })).toBeVisible();
      await page.getByRole("button", { name: "Start assessment", exact: true }).press("Enter");
    });

    await test.step("Choose a native radio answer, submit from review and read the announced result", async () => {
      await expect(page.getByRole("heading", { name: "Question 1 of 1", exact: true })).toBeFocused();
      const group = page.getByRole("group", { name: course.questions[0].prompt, exact: true });
      const first = group.getByRole("radio", { name: "True", exact: true });
      const second = group.getByRole("radio", { name: "False", exact: true });
      await page.keyboard.press("Tab");
      await expect(first).toBeFocused();
      await expect(first).toHaveCSS("outline-style", "solid");
      await page.keyboard.press("ArrowRight");
      await expect(second).toBeChecked();
      await expect(second).toBeFocused();
      await page.keyboard.press("ArrowLeft");
      await expect(first).toBeChecked();
      const reviewAnswers = page.getByRole("button", { name: "Review answers", exact: true });
      await page.keyboard.press("Tab");
      await expect(reviewAnswers).toBeFocused();
      await expectResponsiveAccessibility(page, reviewAnswers);
      await reviewAnswers.press("Enter");

      await expect(page.getByRole("heading", { name: "Review answers", exact: true })).toBeFocused();
      await expect(page.getByText("Answered", { exact: true })).toBeVisible();
      const submit = page.getByRole("button", { name: "Submit answers", exact: true });
      await expect(submit).toBeEnabled();
      await expectResponsiveAccessibility(page, submit);
      await submit.press("Enter");

      await expect(page.getByRole("heading", { name: "Assessment result", level: 1, exact: true })).toBeFocused();
      await expect(page.getByRole("status").filter({ hasText: /^Passed$/ })).toBeVisible();
      const back = page.getByRole("link", { name: "Back to course", exact: true });
      await expectResponsiveAccessibility(page, back);
      await back.press("Enter");
    });

    await test.step("Check the completion checklist and both role-specific progress views", async () => {
      await page.getByRole("link", { name: "Course progress", exact: true }).press("Enter");
      await expect(page.getByRole("heading", { name: "Course progress", level: 1, exact: true })).toBeFocused();
      const checklist = page.getByRole("region", { name: "Completion checklist", exact: true });
      await expect(checklist.getByText("Passed", { exact: true })).toBeVisible();
      await expect(page.getByRole("region", { name: "Earned badge", exact: true })
        .getByRole("heading", { name: course.title, exact: true })).toBeVisible();
      await expectResponsiveAccessibility(page, checklist.getByRole("link", { name: course.lessons[0].title, exact: true }));

      const professorContext = await browser.newContext({
        baseURL, viewport: { width: 320, height: 760 }, reducedMotion: "reduce",
      });
      try {
        const professor = await professorContext.newPage();
        professor.setDefaultTimeout(15_000);
        professor.setDefaultNavigationTimeout(15_000);
        await signIn(professor, owner.email, password, "professor");
        await professor.goto(`/professor/progress/${course.course_id}`);
        const roster = professor.getByRole("region", { name: "Student roster", exact: true });
        await expect(roster.getByText("Completed", { exact: true })).toBeVisible();
        await expectResponsiveAccessibility(professor, professor.getByRole("link", { name: "Back to course", exact: true }));
      } finally {
        await professorContext.close();
      }
    });
  });
});

test("NFR-UX-01 diagnostic unavailable, overview, question, review, and result states stay accessible", async ({ page }) => {
  await withCourseAuthoringFixtures(async ({
    runId, password, owner, createAccount, createTopic, commissionDiagnostic, createDiagnosticDraft, setDiagnosticAvailability,
  }) => {
    const student = await createAccount("accessibility-diagnostic", "student");
    await signIn(page, student.email, password, "student");
    const back = page.getByRole("link", { name: "Back to dashboard", exact: true });
    const start = page.getByRole("button", { name: "Start diagnostic", exact: true });

    await commissionDiagnostic();
    await test.step("Check the unavailable message and the reviewed fixture overview", async () => {
      await page.getByRole("link", { name: "Diagnostic", exact: true }).press("Enter");
      await expect(page.getByRole("region", { name: "Unavailable", exact: true })).toBeVisible();
      await expectResponsiveAccessibility(page, back);

      const topic = await createTopic();
      const diagnostic = await publishDiagnosticFixture(owner.client, `${runId} Accessibility diagnostic fixture`, topic, await createDiagnosticDraft());
      await setDiagnosticAvailability(diagnostic.id);
      await page.reload();
      await expect(page.getByRole("heading", { level: 1, name: "Diagnostic", exact: true })).toBeFocused();
      await expect(page.getByRole("region", { name: "Computer science foundations", exact: true })).toBeVisible();
      await expectResponsiveAccessibility(page, start);
      const question = page.getByRole("heading", { name: "Question 1 of 3", exact: true });
      await observeBrowserAction(page, "diagnostic-accessibility-start", async () => {
        await start.press("Enter");
        await expect(question).toBeFocused();
      }, async (confirmed) => {
        const observedAt = performance.now();
        const focused = confirmed || await expect(question).toBeFocused({ timeout: 5_000 }).then(() => true, () => false);
        const focusAfterAssertionMs = !confirmed && focused ? Math.round(performance.now() - observedAt) : undefined;
        const attempt = await student.client.from("assessment_attempts").select("id")
          .eq("assessment_version_id", diagnostic.id).maybeSingle();
        return { focused, focusAfterAssertionMs, attemptStarted: !!attempt.data, readError: attempt.error?.code };
      }, { messages: ["Checking account access…", "Learning workspace unavailable"] });
    });

    await test.step("Identify unanswered questions, complete the diagnostic and revisit the latest result", async () => {
      const reviewAnswers = page.getByRole("button", { name: "Review answers", exact: true });
      const submit = page.getByRole("button", { name: "Submit answers", exact: true });
      const editFirst = page.getByRole("button", { name: "Edit question 1", exact: true });
      await expectResponsiveAccessibility(page, reviewAnswers);
      await reviewAnswers.press("Enter");
      await expect(page.getByRole("heading", { name: "Review answers", exact: true })).toBeFocused();
      await expect(page.getByText("Unanswered", { exact: true })).toHaveCount(3);
      await expect(submit).toBeDisabled();
      await expectResponsiveAccessibility(page, editFirst);
      await editFirst.press("Enter");

      for (const questionNumber of [1, 2, 3]) {
        const heading = page.getByRole("heading", { name: `Question ${questionNumber} of 3`, exact: true });
        await expect(heading).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(page.getByRole("radio", { name: "True", exact: true })).toBeFocused();
        await page.keyboard.press("Space");
        const next = questionNumber < 3 ? page.getByRole("button", { name: "Next", exact: true }) : reviewAnswers;
        await next.press("Enter");
      }
      await expect(page.getByRole("heading", { name: "Review answers", exact: true })).toBeFocused();
      await expect(submit).toBeEnabled();
      await submit.press("Enter");
      await expect(page.getByRole("heading", { name: "Diagnostic result", level: 1, exact: true })).toBeFocused();
      const outcomes = page.getByRole("region", { name: "Topic outcomes", exact: true });
      await expect(outcomes.getByText("3 of 3 correct", { exact: true })).toBeVisible();
      await expectResponsiveAccessibility(page, back);
      await page.getByRole("link", { name: "Diagnostic overview", exact: true }).press("Enter");
      const latest = page.getByRole("region", { name: "Latest result", exact: true })
        .getByRole("link", { name: "View latest result", exact: true });
      await expectResponsiveAccessibility(page, latest);
    });
  });
});
