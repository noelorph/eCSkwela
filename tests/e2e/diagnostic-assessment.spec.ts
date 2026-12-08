import { expect, test, type Page } from "@playwright/test";
import { z } from "zod";
import { expectAccessiblePage } from "../support/accessibility";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { observeBrowserAction } from "../support/observe-browser-action";
import { withProviderCondition } from "../support/provider-failure";
import { fixtureRow, publishDiagnosticFixture, publishStudentCourse } from "../support/student-learning-fixtures";

test.use({ actionTimeout: 15_000, trace: "off", screenshot: "off", video: "off" });

async function signIn(page: Page, email: string, password: string, observeFreshSignIn = false): Promise<void> {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  const destination = /\/student$/;
  const submit = async () => {
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(destination);
  };
  if (!observeFreshSignIn) return submit();

  const alert = page.locator("form").filter({ has: page.getByLabel("Password") }).getByRole("alert");
  await observeBrowserAction(page, "diagnostic-fresh-sign-in", submit, async (confirmed) => {
    const alertAtAssertion = await alert.isVisible();
    const started = performance.now();
    const redirected = confirmed || await page.waitForURL(destination, { timeout: 5_000 }).then(() => true, () => false);
    return {
      cookieClearedContextReused: true,
      redirected, lateRedirectMs: !confirmed && redirected ? Math.round(performance.now() - started) : undefined,
      alertAtAssertion, alertAfterObservation: await alert.isVisible(),
      onSignIn: new URL(page.url()).pathname === "/sign-in",
    };
  }, {
    credentialForm: true,
    expectedRedirect: "/student",
    pending: page.getByRole("button", { name: "Signing in…", exact: true }),
    messages: [
      "Sign-in failed. Check your email and password.",
      "Sign-in is temporarily unavailable. Try again in a moment.",
      "Enter a valid email and password.",
    ],
  });
}

const attemptPath = /\/student\/attempts\/[0-9a-f-]{36}$/;
const attemptIdentity = (page: Page) => z.uuid().parse(new URL(page.url()).pathname.split("/").at(-1));

test("FR-DIAG-02/03 and FR-ASSESS-01 keep completed results and the precise place in a diagnostic retake", async ({ page, browser, baseURL }) => {
  test.setTimeout(240_000);
  await withCourseAuthoringFixtures(async ({
    runId, password, owner, createAccount, createTopic, commissionDiagnostic, createDiagnosticDraft, setDiagnosticAvailability,
  }) => {
    const student = await createAccount("diagnostic-student", "student");
    const other = await createAccount("diagnostic-other", "student");
    const topic = await createTopic();
    const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
    const link = (page: Page, name: string) => page.getByRole("link", { name, exact: true });
    const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });
    const select = (page: Page, option: "True" | "False") => page.getByRole("radio", { name: option, exact: true }).check();
    const review = (page: Page) => button(page, "Review answers").click();

    await commissionDiagnostic();
    await test.step("Show the unavailable route before a reviewed fixture exists", async () => {
      await signIn(page, student.email, password);
      await link(page, "Diagnostic").click();
      await expect(heading(page, "Unavailable")).toBeVisible();
      await expect(button(page, "Start diagnostic")).toHaveCount(0);
      await link(page, "Back to dashboard").click();
      await expect(page).toHaveURL(/\/student$/);
    });

    const diagnostic = await publishDiagnosticFixture(owner.client, `${runId}-Diagnostic fixture`, topic, await createDiagnosticDraft());
    await test.step("Keep the reviewed publication unavailable until database activation", async () => {
      await page.goto("/student/diagnostic");
      await expect(heading(page, "Unavailable")).toBeVisible();
      await expect(button(page, "Start diagnostic")).toHaveCount(0);
    });
    await setDiagnosticAvailability(diagnostic.id);
    await test.step("Offer recovery when the diagnostic overview cannot be loaded", async () => {
      await withProviderCondition("diagnostic-overview", async () => {
        await page.goto("/student/diagnostic");
        await expect(heading(page, "Learning workspace unavailable")).toBeVisible();
        await expect(heading(page, "Unavailable")).toHaveCount(0);
        await expect(button(page, "Try again")).toBeEnabled();
      });
    });
    const course = await publishStudentCourse(owner.client, `${runId}-Required assessment fixture`, [], { required: true });
    const enrollment = fixtureRow(await student.client.rpc("enroll_in_course", {
      p_course_id: course.course_id, p_expected_version_id: course.id,
    }), z.object({ id: z.uuid() }));
    for (const lesson of course.lessons.filter((lesson) => lesson.required_for_completion)) {
      expect((await student.client.rpc("confirm_lesson", { p_enrollment_id: enrollment.id, p_lesson_id: lesson.id })).error).toBeNull();
    }

    await test.step("Save and revise answers, review blank questions, then complete with a zero score", async () => {
      await page.goto("/student/diagnostic");
      await expect(heading(page, "Diagnostic")).toBeVisible();
      await expect(page.getByText(`${runId}-authoring-topic`, { exact: true })).toBeVisible();
      await expect(page.getByRole("region", { name: "Computer science foundations" }).getByText("3", { exact: true })).toBeVisible();
      await button(page, "Start diagnostic").click();
      await expect(page).toHaveURL(attemptPath);
      await expect(page.getByText("Question 1 of 3", { exact: true })).toBeVisible();
      await expect(page.getByText(diagnostic.questions[1].prompt, { exact: true })).toHaveCount(0);
      await expectAccessiblePage(page);

      await select(page, "True");
      await withProviderCondition("assessment-navigation", async () => {
        await button(page, "Next").click();
        await expect(button(page, "Retry saving")).toBeEnabled();
        await expect(heading(page, "Question 1 of 3")).toBeVisible();
        await expect(page.getByRole("radio", { name: "True", exact: true })).toBeChecked();
      });
      await button(page, "Retry saving").click();
      await expect(page.getByText("Question 2 of 3", { exact: true })).toBeVisible();
      await button(page, "Previous").click();
      await expect(page.getByRole("radio", { name: "True", exact: true })).toBeChecked();
      await select(page, "False");
      await review(page);
      await expect(heading(page, "Review answers")).toBeVisible();
      await expect(page.getByText("Answered", { exact: true })).toHaveCount(1);
      await expect(page.getByText("Unanswered", { exact: true })).toHaveCount(2);
      await expect(button(page, "Submit answers")).toBeDisabled();
      await page.reload();
      await expect(heading(page, "Review answers")).toBeVisible();
      await button(page, "Edit question 2").click();
      await expect(page.getByText("Question 2 of 3", { exact: true })).toBeVisible();
      await select(page, "False");
      await button(page, "Next").click();
      await expect(page.getByText("Question 3 of 3", { exact: true })).toBeVisible();
      await select(page, "False");
      await review(page);
      await expect(page.getByText("Answered", { exact: true })).toHaveCount(3);
      await button(page, "Submit answers").click();
      await expect(heading(page, "Diagnostic result")).toBeVisible();
      await expect(page.getByText("0 of 3 correct", { exact: true }).first()).toBeVisible();
      await expect(page.getByText(`${runId}-authoring-topic`, { exact: true })).toBeVisible();
      await expect(page.getByText(diagnostic.questions[0].explanation, { exact: true })).toHaveCount(0);
      await expect(link(page, "Back to dashboard")).toHaveAttribute("data-variant", "primary");
      await expectAccessiblePage(page);
    });

    const firstId = attemptIdentity(page);
    const resultFields = "id, assessment_version_id, enrollment_id, passed, correct_count, question_count, submitted_at";
    const firstResult = await student.client.from("assessment_attempts").select(resultFields).eq("id", firstId).single();
    expect(firstResult).toMatchObject({ error: null, data: {
      id: firstId, assessment_version_id: diagnostic.id, enrollment_id: null, passed: null, correct_count: 0, question_count: 3,
      submitted_at: expect.any(String),
    } });
    expect(await student.client.from("attempt_topic_results").select("topic_id, correct_count, question_count").eq("attempt_id", firstId))
      .toMatchObject({ error: null, data: [{ topic_id: topic, correct_count: 0, question_count: 3 }] });
    expect(await student.client.from("course_completions").select("id").eq("enrollment_id", enrollment.id))
      .toMatchObject({ error: null, data: [] });
    expect(await other.client.from("assessment_attempts").select("id").eq("id", firstId)).toMatchObject({ error: null, data: [] });
    expect((await other.client.rpc("assessment_feedback", { p_attempt_id: firstId })).error?.code).toBe("42501");

    await test.step("Keep the first result visible and resume the pinned retake after disabling new starts", async () => {
      await link(page, "Back to dashboard").click();
      await link(page, "Diagnostic").click();
      await expect(link(page, "View latest result")).toHaveAttribute("href", `/student/attempts/${firstId}`);
      await button(page, "Retake").click();
      await expect(page).toHaveURL(attemptPath);
      const retakeId = attemptIdentity(page);
      expect(retakeId).not.toBe(firstId);
      await select(page, "True");
      await button(page, "Next").click();
      await expect(page.getByText("Question 2 of 3", { exact: true })).toBeVisible();

      const freshContext = await browser.newContext({ baseURL });
      try {
        const stale = await freshContext.newPage();
        await signIn(stale, other.email, password);
        await link(stale, "Diagnostic").click();
        await expect(button(stale, "Start diagnostic")).toBeEnabled();
        await publishDiagnosticFixture(owner.client, `${runId}-Revised diagnostic fixture`, topic, await createDiagnosticDraft());
        await button(stale, "Start diagnostic").click();
        await expect(stale.getByText("The diagnostic has changed. Reload its overview to try again.")).toBeVisible();

        await setDiagnosticAvailability(null);
        await freshContext.clearCookies();
        const fresh = await freshContext.newPage();
        await signIn(fresh, student.email, password, true);
        await link(fresh, "Diagnostic").click();
        await expect(heading(fresh, "Unavailable")).toBeVisible();
        await expect(link(fresh, "View latest result")).toHaveAttribute("href", `/student/attempts/${firstId}`);
        await link(fresh, "Resume retake").click();
        await expect(fresh).toHaveURL(new RegExp(`/student/attempts/${retakeId}$`));
        await expect(fresh.getByText("Question 2 of 3", { exact: true })).toBeVisible();
        await button(fresh, "Previous").click();
        await expect(heading(fresh, "Question 1 of 3")).toBeVisible();
        await expect(fresh.getByRole("radio", { name: "True", exact: true })).toBeChecked();
        await button(fresh, "Next").click();
        await expect(heading(fresh, "Question 2 of 3")).toBeVisible();
        await select(fresh, "True");
        await button(fresh, "Next").click();
        await expect(heading(fresh, "Question 3 of 3")).toBeVisible();
        await select(fresh, "True");
        await review(fresh);
        await expect(fresh.getByText("Answered", { exact: true })).toHaveCount(3);
        await button(fresh, "Submit answers").click();
        await expect(heading(fresh, "Diagnostic result")).toBeVisible();
        await expect(fresh.getByText("3 of 3 correct", { exact: true }).first()).toBeVisible();

        await fresh.goto("/student/diagnostic");
        await expect(button(fresh, "Retake")).toHaveCount(0);
        await expect(link(fresh, "View latest result")).toHaveAttribute("href", `/student/attempts/${retakeId}`);
        await fresh.getByRole("link", { name: /^Attempt 1/ }).click();
        await expect(fresh).toHaveURL(new RegExp(`/student/attempts/${firstId}$`));
        await expect(fresh.getByText("0 of 3 correct", { exact: true }).first()).toBeVisible();
        expect(await student.client.from("assessment_attempts").select(resultFields).eq("id", firstId).single())
          .toMatchObject({ error: null, data: firstResult.data });
      } finally {
        await freshContext.close();
      }
    });
  });
});
