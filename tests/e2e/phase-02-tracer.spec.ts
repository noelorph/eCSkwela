import { assessmentActionMessages, observeBrowserAction } from "../support/observe-browser-action";
import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { authenticatorCode } from "../support/authenticator-code";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import {
  assertHostedTestConfiguration,
  assignFixtureAdministrator,
  createFixtureRunId,
  createFixtureUser,
  deleteFixtureUser,
} from "../support/hosted-project";
import { removeFixtureCourses } from "../support/phase-02-course-cleanup";
import { fixtureRow, publishStudentCourse } from "../support/student-learning-fixtures";

test.use({ trace: "off", screenshot: "off", video: "off" });

async function signIn(page: Page, email: string, password: string, role: "professor" | "student"): Promise<void> {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${role}$`));
}

test("FR-ASSESS-04 preserves the exact passing percentage through author edits and student grading", async ({ page }) => {
  test.setTimeout(180_000);
  await withCourseAuthoringFixtures(async ({ runId, password, owner, createAccount }) => {
    const threshold = "50.00000000000000000001";
    const savedTitle = "Revised assessment title";
    const firstStudent = await createAccount("first-student", "student");
    const secondStudent = await createAccount("second-student", "student");
    const course = await publishStudentCourse(owner.client, `${runId}-Exact assessment grading`, [], {
      questionCount: 2,
      policy: { version: 1, passing_percentage: 50, attempt_limit: 2, feedback: "immediate" },
    });
    expect((await firstStudent.client.rpc("enroll_in_course", {
      p_course_id: course.course_id, p_expected_version_id: course.id,
    })).error).toBeNull();

    const identity = z.object({ id: z.uuid(), draft_revision: z.number().int() });
    const courseDraft = fixtureRow(await owner.client.rpc("revise_course", {
      p_course_id: course.course_id, p_expected_published_version_id: course.id,
    }), identity);
    const assessment = fixtureRow(await owner.client.from("assessment_versions").select("id, draft_revision")
      .eq("course_version_id", courseDraft.id).single(), identity);

    // Seed a legacy draft with a numeric JSON token that cannot survive JSON.parse as a JS number.
    const { origin, publishableKey } = assertHostedTestConfiguration();
    const { data: { session } } = await owner.client.auth.getSession();
    if (!session) throw new Error("The fixture professor session is unavailable.");
    const seeded = await fetch(`${origin}/rest/v1/rpc/save_assessment_draft`, {
      method: "POST",
      headers: {
        apikey: publishableKey,
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
      },
      body: `{"p_version_id":"${assessment.id}","p_expected_revision":${assessment.draft_revision},
        "p_changes":{"policy":{"version":1,"passing_percentage":${threshold},"attempt_limit":2,"feedback":"immediate"}}}`,
    });
    expect(seeded.ok).toBe(true);
    const readStoredThreshold = () => owner.client.from("assessment_versions")
      .select("title, draft_revision, policy, exact:policy->>passing_percentage").eq("id", assessment.id).single();
    const before = await readStoredThreshold();
    expect(before).toMatchObject({ error: null, data: { exact: threshold } });

    await signIn(page, owner.email, password, "professor");
    await page.goto(`/professor/courses/${courseDraft.id}`);
    await page.getByRole("tab", { name: "Assessments", exact: true }).click();
    const input = page.getByLabel("Passing percentage", { exact: true });
    await expect.soft(input).toHaveValue(threshold, { timeout: 2_000 });
    await page.getByLabel("Assessment title", { exact: true }).fill(savedTitle);
    await observeBrowserAction(page, "save-exact-assessment-title", async () => {
      await page.getByRole("button", { name: "Save assessment", exact: true }).click();
      await expect(page.getByText("Assessment saved.", { exact: true })).toBeVisible();
    }, async () => {
      const current = await readStoredThreshold();
      return {
        beforeRevision: before.data?.draft_revision, revision: current.data?.draft_revision,
        titleSaved: current.data?.title === savedTitle, exactThreshold: current.data?.exact,
        readError: current.error?.code,
      };
    }, { messages: assessmentActionMessages });
    await page.reload();
    await page.getByRole("tab", { name: "Assessments", exact: true }).click();
    await expect.soft(input).toHaveValue(threshold, { timeout: 2_000 });
    expect.soft(await readStoredThreshold()).toMatchObject({
      error: null, data: { title: savedTitle, exact: threshold, policy: { passing_percentage: expect.any(Number) } },
    });

    const currentAssessment = fixtureRow(await owner.client.from("assessment_versions").select("id, draft_revision")
      .eq("id", assessment.id).single(), identity);
    expect((await owner.client.rpc("review_assessment_draft", {
      p_version_id: currentAssessment.id, p_expected_revision: currentAssessment.draft_revision,
    })).error).toBeNull();
    expect((await owner.client.rpc("review_course_draft", {
      p_version_id: courseDraft.id, p_expected_revision: courseDraft.draft_revision,
    })).error).toBeNull();
    expect((await owner.client.rpc("publish_course", {
      p_version_id: courseDraft.id, p_expected_revision: courseDraft.draft_revision,
      p_expected_assessment_revisions: { [currentAssessment.id]: currentAssessment.draft_revision },
    })).error).toBeNull();
    expect((await secondStudent.client.rpc("enroll_in_course", {
      p_course_id: course.course_id, p_expected_version_id: courseDraft.id,
    })).error).toBeNull();

    const scoreFields = "assessment_version_id, correct_count, question_count, passed";
    for (const [student, assessmentId, publishedThreshold, passed] of [
      [firstStudent, course.assessmentId, "50", true],
      [secondStudent, assessment.id, threshold, false],
    ] as const) {
      await page.context().clearCookies();
      await signIn(page, student.email, password, "student");
      await page.goto(`/student/courses/${course.course_id}/learn`);
      const overview = page.getByRole("region", {
        name: passed ? "Understanding the foundations" : savedTitle, exact: true,
      });
      await expect.soft(overview.getByText(`${publishedThreshold}%`, { exact: true })).toBeVisible({ timeout: 2_000 });
      await overview.getByRole("button", { name: "Start assessment", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Question 1 of 2" })).toBeVisible();
      if (passed) {
        const canonicalUrl = new URL(page.url());
        const attemptId = z.uuid().parse(canonicalUrl.pathname.split("/").at(-1));
        await page.goto(`/student/attempts/${attemptId.toUpperCase()}`);
        await expect(page).toHaveURL(canonicalUrl.href);
      }
      await page.getByRole("radio", { name: "True", exact: true }).check();
      await page.getByRole("button", { name: "Next", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Question 2 of 2" })).toBeVisible();
      await page.getByRole("radio", { name: "False", exact: true }).check();
      await page.getByRole("button", { name: "Review answers", exact: true }).click();
      await page.getByRole("button", { name: "Submit answers", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Assessment result" })).toBeVisible();
      await expect.soft(page.getByText(passed ? "Passed" : "Did not pass", { exact: true })).toBeVisible({ timeout: 2_000 });
      await expect(page.getByRole("link", { name: "Try again", exact: true })).toHaveCount(passed ? 0 : 1);
      expect.soft(await student.client.from("assessment_attempts").select(scoreFields).single()).toMatchObject({
        error: null, data: { assessment_version_id: assessmentId, correct_count: 1, question_count: 2, passed },
      });
    }
  });
});

test("FR-ROLE-02, FR-COURSE-01/06, FR-ASSESS-01/04, FR-LEARN-01/05 publish a reviewed course and earn its badge", async ({
  page, browser, baseURL,
}) => {
  test.setTimeout(180_000);
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const runId = createFixtureRunId();
  const password = randomUUID();
  const title = `${runId}-Reviewed text course`;
  const lessonTitle = "Combine meaningful tests";
  const markdown = "## Lesson notes\n\nA **regression test** protects a behavior that previously failed.\n\n<b>Raw tag sample</b>";
  const question = "What does a regression test protect?";
  const correct = "A previously fixed behavior";
  const incorrect = "Only the visual style";
  const explanation = "A regression test guards against reintroducing a previously fixed problem.";
  const fixtureIds: string[] = [];
  let courseOwnerId: string | undefined;
  const professorContext = await browser.newContext({ baseURL });
  const studentContext = await browser.newContext({ baseURL });
  const professorPage = await professorContext.newPage();
  const studentPage = await studentContext.newPage();

  async function fixture(label: string, role?: "professor" | "student") {
    const email = `${runId}-${label}@example.com`;
    const id = await createFixtureUser(runId, email, password, role ? {
      full_name: `Phase 2 fixture ${label}`,
      requested_role: role,
    } : undefined);
    fixtureIds.push(id);
    if (label === "owner") courseOwnerId = id;
    const client = createClient<Database>(origin, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const login = await client.auth.signInWithPassword({ email, password });
    expect(login.error).toBeNull();
    expect(login.data.user?.id).toBe(id);
    return { id, email, client };
  }

  const failures: unknown[] = [];
  try {
    const administrator = await fixture("reviewer");
    const factor = await administrator.client.auth.mfa.enroll({ factorType: "totp" });
    if (factor.error) throw new Error("Could not enroll the reviewer authenticator.");
    const verified = await administrator.client.auth.mfa.challengeAndVerify({
      factorId: factor.data.id,
      code: authenticatorCode(factor.data.totp.secret),
    });
    expect(verified.error).toBeNull();
    await assignFixtureAdministrator(runId, administrator.id, administrator.client, factor.data.id);

    const professor = await fixture("owner", "professor");
    const otherProfessor = await fixture("other-professor", "professor");
    const student = await fixture("student", "student");
    for (const [applicant, role] of [[professor, "professor"], [otherProfessor, "professor"], [student, "student"]] as const) {
      const application = await applicant.client.from("account_applications").select("id").single();
      if (application.error) throw new Error("Could not read the run-owned application.");
      const decision = await administrator.client.rpc("review_application_decision", {
        application_id: application.data.id,
        decision: "approved",
        decision_reason: runId,
      });
      expect(decision).toMatchObject({ error: null, data: { applied: true } });
      expect(await applicant.client.rpc("current_access_role")).toMatchObject({ error: null, data: role });
    }

    await signIn(professorPage, professor.email, password, "professor");
    await signIn(studentPage, student.email, password, "student");
    await signIn(page, otherProfessor.email, password, "professor");
    await professorPage.getByRole("button", { name: "Create course", exact: true }).click();
    await professorPage.getByRole("dialog", { name: "Choose course format" }).getByRole("button", { name: "Text", exact: true }).click();
    await expect(professorPage).toHaveURL(/\/professor\/courses\/[0-9a-f-]{36}/);
    const editorPath = new URL(professorPage.url()).pathname;
    const versionId = editorPath.split("/").at(-1);
    if (!versionId) throw new Error("The editor did not identify a saved course version.");

    await test.step("Refuse a different professor and an unreviewed draft", async () => {
      await page.goto(editorPath);
      await expect(page.getByRole("heading", { name: "404", exact: true })).toBeVisible();
      await expect(page.getByRole("textbox", { name: "Course title" })).toHaveCount(0);
      expect(await otherProfessor.client.from("course_versions").select("id").eq("id", versionId))
        .toMatchObject({ error: null, data: [] });
      expect((await otherProfessor.client.rpc("review_course_draft", {
        p_version_id: versionId, p_expected_revision: 1,
      })).error?.code).toBe("42501");
      expect((await professor.client.rpc("publish_course", {
        p_version_id: versionId, p_expected_revision: 1, p_expected_assessment_revisions: {},
      })).error?.code).toBe("23514");
      expect(await student.client.from("course_versions").select("id").eq("id", versionId))
        .toMatchObject({ error: null, data: [] });
    });

    await test.step("Save and review the professor's lesson and assessment", async () => {
      await professorPage.getByLabel("Course title", { exact: true }).fill(title);
      await professorPage.getByLabel("Course summary", { exact: true }).fill("Practice testing behavior after a fix.");
      await professorPage.getByLabel("Lesson title", { exact: true }).fill(lessonTitle);
      await professorPage.getByLabel("Lesson Markdown", { exact: true }).fill(markdown);
      await professorPage.getByRole("button", { name: "Save draft", exact: true }).click();
      await expect(professorPage.getByText("Draft saved.", { exact: true })).toBeVisible();
      await professorPage.reload();
      await expect(professorPage.getByLabel("Lesson Markdown", { exact: true })).toHaveValue(markdown);

      await professorPage.getByRole("tab", { name: "Review", exact: true }).click();
      const review = professorPage.getByRole("tabpanel", { name: "Review" });
      await review.getByLabel("Required or optional", { exact: true }).selectOption("true");
      await professorPage.getByRole("button", { name: "Save draft", exact: true }).click();
      await expect(professorPage.getByRole("status").filter({ hasText: "Draft saved." })).toBeVisible();

      await professorPage.getByRole("tab", { name: "Assessments", exact: true }).click();
      await professorPage.getByRole("button", { name: "Add assessment", exact: true }).click();
      await professorPage.getByLabel("Assessment title", { exact: true }).fill("Review the lesson");
      const threshold = professorPage.getByLabel("Passing percentage", { exact: true });
      await threshold.fill("100.000000000000001");
      const saveAssessment = professorPage.getByRole("button", { name: "Save assessment", exact: true });
      const readPolicy = () => professor.client.from("assessment_versions")
        .select("draft_revision, title, required_for_completion, exact:policy->>passing_percentage, policy")
        .eq("course_version_id", versionId).single();
      const before = await readPolicy();
      const inspectPolicy = async () => {
        const current = await readPolicy();
        return {
          beforeRevision: before.data?.draft_revision, revision: current.data?.draft_revision,
          exactThreshold: current.data?.exact, titleSaved: current.data?.title === "Review the lesson",
          otherFieldsUnchanged: current.data?.required_for_completion === before.data?.required_for_completion
            && JSON.stringify(current.data?.policy) === JSON.stringify(before.data?.policy),
          readError: current.error?.code,
        };
      };
      await observeBrowserAction(professorPage, "reject-percentage-above-100", async () => {
        await saveAssessment.click();
        await expect(professorPage.getByRole("alert").filter({
          hasText: "Check the assessment, answer options and policy fields.",
        })).toBeVisible();
      }, inspectPolicy, { messages: assessmentActionMessages });
      await expect(threshold).toHaveValue("100.000000000000001");
      await threshold.fill("1e-400");
      await observeBrowserAction(professorPage, "save-subnormal-percentage", async () => {
        await saveAssessment.click();
        await expect(professorPage.getByText("Assessment saved.", { exact: true })).toBeVisible();
      }, inspectPolicy, { messages: assessmentActionMessages });
      const subnormal = `0.${"0".repeat(399)}1`;
      expect(await readPolicy()).toMatchObject({ error: null, data: { exact: subnormal } });
      await professorPage.reload();
      await professorPage.getByRole("tab", { name: "Assessments", exact: true }).click();
      await expect(threshold).toHaveValue(subnormal);
      await threshold.fill("1e-16384");
      await saveAssessment.click();
      await expect(threshold).toHaveAttribute("aria-invalid", "true");
      await expect(threshold).toHaveAccessibleDescription(/at most 16,383 fractional digits/);
      await professorPage.getByLabel("Question prompt", { exact: true }).fill(question);
      await professorPage.getByLabel("Option 1", { exact: true }).fill(correct);
      await professorPage.getByLabel("Option 2", { exact: true }).fill(incorrect);
      await professorPage.getByLabel("Correct option", { exact: true }).selectOption("one");
      await professorPage.getByLabel("Explanation", { exact: true }).fill(explanation);
      await professorPage.getByLabel("Passing percentage", { exact: true }).fill("100");
      await professorPage.getByLabel("Attempt limit", { exact: true }).fill("1");
      await professorPage.getByLabel("Feedback timing", { exact: true }).selectOption("immediate");
      const assessmentPanel = professorPage.getByRole("tabpanel", { name: "Assessments" });
      await assessmentPanel.getByLabel("Required or optional", { exact: true }).selectOption("true");
      await professorPage.getByRole("button", { name: "Save assessment", exact: true }).click();
      await expect(professorPage.getByText("Assessment saved.", { exact: true })).toBeVisible();
      await professorPage.getByRole("button", { name: "Confirm assessment review", exact: true }).click();
      await expect(professorPage.getByRole("status").filter({ hasText: "Assessment review confirmed." })).toBeVisible();

      await professorPage.getByRole("tab", { name: "Review", exact: true }).click();
      await expect(professorPage.getByRole("button", { name: "Publish", exact: true })).toBeDisabled();
      const [courseDraft, reviewedAssessment] = await Promise.all([
        professor.client.from("course_versions").select("draft_revision, reviewed_revision")
          .eq("id", versionId).single(),
        professor.client.from("assessment_versions").select("id, draft_revision, reviewed_revision")
          .eq("course_version_id", versionId).single(),
      ]);
      if (courseDraft.error || reviewedAssessment.error) throw new Error("Could not inspect the review state.");
      expect(courseDraft.data.reviewed_revision).toBeNull();
      expect(reviewedAssessment.data.reviewed_revision).toBe(reviewedAssessment.data.draft_revision);
      expect(await professor.client.rpc("publish_course", {
        p_version_id: versionId,
        p_expected_revision: courseDraft.data.draft_revision,
        p_expected_assessment_revisions: { [reviewedAssessment.data.id]: reviewedAssessment.data.draft_revision },
      })).toMatchObject({ error: { code: "23514", message: "Confirm the current course review before publishing" } });
      expect(await professor.client.from("course_versions").select("published_at").eq("id", versionId).single())
        .toMatchObject({ error: null, data: { published_at: null } });
      await professorPage.getByRole("button", { name: "Confirm course review", exact: true }).click();
      const publish = professorPage.getByRole("button", { name: "Publish", exact: true });
      await expect(publish).toBeEnabled();
      await publish.click();
      await expect(professorPage.getByRole("heading", { name: "Published course", exact: true })).toBeVisible();
      await professorPage.reload();
      await expect(professorPage.getByRole("heading", { name: "Published course", exact: true })).toBeVisible();
    });

    const published = await professor.client.from("course_versions")
      .select("course_id, title, published_at, version_number, completion_policy, reviewed_revision, draft_revision")
      .eq("id", versionId).single();
    if (published.error) throw new Error("Could not inspect the persisted published course version.");
    const courseId = published.data.course_id;
    expect(published.data).toMatchObject({
      title, version_number: 1, reviewed_revision: published.data.draft_revision,
      completion_policy: { version: 1, lesson_confirmation: "student" },
    });
    expect(published.data.published_at).toEqual(expect.any(String));
    const assessment = await professor.client.from("assessment_versions")
      .select("id, published_at, required_for_completion, policy, reviewed_revision, draft_revision")
      .eq("course_version_id", versionId).single();
    if (assessment.error) throw new Error("Could not inspect the persisted assessment version.");
    expect(assessment.data).toMatchObject({
      published_at: expect.any(String), required_for_completion: true, reviewed_revision: assessment.data.draft_revision,
      policy: { version: 1, passing_percentage: 100, attempt_limit: 1, feedback: "immediate" },
    });

    await test.step("Discover, save, enroll, and study without a diagnostic", async () => {
      await studentPage.goto("/student/courses");
      await studentPage.getByRole("link", { name: title, exact: true }).click();
      await expect(studentPage).toHaveURL(new RegExp(`/student/courses/${courseId}$`));
      await studentPage.getByRole("button", { name: "Save course", exact: true }).click();
      await expect(studentPage.getByText("Course saved.", { exact: true })).toBeVisible();
      await studentPage.reload();
      await expect(studentPage.getByRole("button", { name: /remove (?:bookmark|from saved courses)/i })).toBeVisible();
      await studentPage.getByRole("button", { name: "Enroll", exact: true }).click();
      await expect(studentPage).toHaveURL(new RegExp(`/student/courses/${courseId}/learn(?:\\?.*)?$`));
      await expect(studentPage.getByRole("heading", { name: "Lesson notes", exact: true })).toBeVisible();
      await expect(studentPage.getByText("regression test", { exact: true })).toBeVisible();
      await expect(studentPage.locator("main b", { hasText: "Raw tag sample" })).toHaveCount(0);
      await studentPage.getByRole("button", { name: "Mark lesson complete", exact: true }).click();
      await expect(studentPage.getByText("Lesson complete.", { exact: true })).toBeVisible();
      await studentPage.reload();
      await expect(studentPage.getByRole("button", { name: "Mark lesson complete", exact: true })).toHaveCount(0);
      await expect(studentPage.getByText("100%", { exact: true })).toBeVisible();
      expect(await student.client.from("completion_badges").select("completion_id").eq("course_id", courseId))
        .toMatchObject({ error: null, data: [] });
      await studentPage.getByRole("button", { name: "Start assessment", exact: true }).click();
    });

    await expect(studentPage).toHaveURL(/\/student\/attempts\/[0-9a-f-]{36}/, { timeout: 20_000 });
    const attemptId = new URL(studentPage.url()).pathname.split("/").at(-1);
    if (!attemptId) throw new Error("The result did not retain its attempt identity.");

    await test.step("Reload a stale review, submit the current answer and revisit the result", async () => {
      await expect(studentPage.getByText(question, { exact: true })).toBeVisible();
      await expect(studentPage.getByText(explanation, { exact: true })).toHaveCount(0);
      const answer = studentPage.getByRole("radio", { name: correct, exact: true });
      await answer.check();
      const review = studentPage.getByRole("button", { name: "Review answers", exact: true });
      const edit = studentPage.getByRole("button", { name: "Edit question 1", exact: true });
      await review.click();
      await expect(studentPage.getByRole("heading", { name: "Review answers", exact: true })).toBeVisible();
      const submit = studentPage.getByRole("button", { name: "Submit answers", exact: true });
      await expect(submit).toBeEnabled();
      await studentPage.reload();
      await expect(submit).toBeEnabled();
      await edit.click();
      await expect(answer).toBeChecked();
      await review.click();
      await expect(submit).toBeEnabled();

      const selected = await student.client.from("attempt_answers").select("question_id").eq("attempt_id", attemptId).single();
      if (selected.error) throw selected.error;
      const wrongOption = await student.client.from("question_options").select("id")
        .eq("question_id", selected.data.question_id).eq("text", incorrect).single();
      if (wrongOption.error) throw wrongOption.error;
      expect(await student.client.rpc("save_attempt_answer", {
        p_attempt_id: attemptId, p_expected_answer_revision: 1,
        p_question_id: selected.data.question_id, p_selected_option_id: wrongOption.data.id,
      })).toMatchObject({ error: null, data: attemptId });
      await submit.click();
      await expect(studentPage.getByRole("alert").filter({
        hasText: "The saved answers have changed.",
      })).toBeVisible();
      await expect(submit).toBeDisabled();
      expect(await student.client.from("assessment_attempts").select("answer_revision, submitted_at, correct_count")
        .eq("id", attemptId).single()).toMatchObject({
        error: null, data: { answer_revision: 2, submitted_at: null, correct_count: null },
      });
      await studentPage.getByRole("button", { name: "Discard unsaved changes and reload", exact: true }).click();
      await expect(edit).toBeEnabled();
      await edit.click();
      await expect(studentPage.getByRole("radio", { name: incorrect, exact: true })).toBeChecked();
      await answer.check();
      await review.click();
      await expect(submit).toBeEnabled();
      await submit.click();
      await expect(studentPage.getByText("Passed", { exact: true })).toBeVisible();
      await expect(studentPage.getByText(explanation, { exact: true })).toBeVisible();
      await studentPage.reload();
      await expect(studentPage.getByText("Passed", { exact: true })).toBeVisible();
      await expect(studentPage.getByText("1 of 1 correct", { exact: true })).toBeVisible();
      await expect(studentPage.getByRole("definition").filter({ hasText: /^0$/ })).toBeVisible();
      await expect(studentPage.getByText(explanation, { exact: true })).toBeVisible();
      await studentPage.getByRole("link", { name: "Back to course", exact: true }).click();
      await studentPage.getByRole("link", { name: "Course progress", exact: true }).click();
      await expect(studentPage.getByRole("heading", { name: "Course progress", exact: true })).toBeVisible();
    });

    const enrollment = await student.client.from("enrollments")
      .select("id, course_version_id").eq("course_id", courseId).single();
    if (enrollment.error) throw new Error("Could not inspect the student's pinned enrollment.");
    expect(enrollment.data.course_version_id).toBe(versionId);
    const progress = await student.client.from("lesson_progress")
      .select("confirmed_at").eq("enrollment_id", enrollment.data.id).single();
    expect(progress).toMatchObject({ error: null, data: { confirmed_at: expect.any(String) } });
    expect(await student.client.from("course_bookmarks").select("course_id").eq("course_id", courseId).single())
      .toMatchObject({ error: null, data: { course_id: courseId } });
    const resultFields = "id, assessment_version_id, course_version_id, answer_revision, correct_count, question_count, passed, submitted_at";
    const attempt = await student.client.from("assessment_attempts").select(resultFields)
      .eq("enrollment_id", enrollment.data.id).single();
    expect(attempt).toMatchObject({ error: null, data: {
      id: attemptId, assessment_version_id: assessment.data.id, course_version_id: versionId,
      answer_revision: 3, correct_count: 1, question_count: 1, passed: true, submitted_at: expect.any(String),
    } });

    expect((await student.client.rpc("finalize_assessment_attempt", {
      p_attempt_id: attemptId, p_expected_answer_revision: 3,
    })).error).toBeNull();
    expect(await student.client.from("assessment_attempts").select(resultFields)
      .eq("enrollment_id", enrollment.data.id).single()).toMatchObject({ error: null, data: attempt.data });

    const completion = await student.client.from("course_completions")
      .select("id, course_version_id, completed_at").eq("enrollment_id", enrollment.data.id).single();
    if (completion.error) throw new Error("The enrollment did not have exactly one verified completion.");
    expect(completion.data.course_version_id).toBe(versionId);
    expect(await student.client.from("completion_assessment_evidence")
      .select("attempt_id").eq("completion_id", completion.data.id).single())
      .toMatchObject({ error: null, data: { attempt_id: attemptId } });
    expect(await student.client.from("completion_badges")
      .select("completion_id, title, course_version_id, completed_at").eq("course_id", courseId).single())
      .toMatchObject({ error: null, data: {
        completion_id: completion.data.id, title, course_version_id: versionId, completed_at: completion.data.completed_at,
      } });

    await test.step("Both progress and Student home show the earned course and completion date", async () => {
      const badge = studentPage.getByRole("article").filter({
        has: studentPage.getByRole("heading", { name: title, exact: true }),
      });
      await studentPage.reload();
      await expect(badge.getByText("Course completion badge", { exact: true })).toBeVisible();
      await expect(badge.locator("time")).toHaveAttribute("datetime", completion.data.completed_at);
      await studentPage.getByRole("link", { name: "Student home", exact: true }).click();
      await expect(studentPage.getByRole("heading", { name: "Earned badges", exact: true })).toBeVisible();
      await expect(badge.getByText("Course completion badge", { exact: true })).toBeVisible();
      await expect(badge.locator("time")).toHaveAttribute("datetime", completion.data.completed_at);
    });
  } catch (error) {
    failures.push(error);
  } finally {
    const closed = await Promise.allSettled([professorContext.close(), studentContext.close()]);
    for (const result of closed) if (result.status === "rejected") failures.push(result.reason);

    let coursesRemoved = !courseOwnerId;
    if (courseOwnerId) {
      try {
        await removeFixtureCourses(runId, courseOwnerId);
        coursesRemoved = true;
      } catch (error) {
        failures.push(error);
      }
    }
    if (coursesRemoved) {
      const deleted = await Promise.allSettled(fixtureIds.map((id) => deleteFixtureUser(runId, id)));
      for (const result of deleted) if (result.status === "rejected") failures.push(result.reason);
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, "Tracer or isolated fixture cleanup failed.");
});
