import { expect, test, type Page } from "@playwright/test";
import { z } from "zod";
import { buildDataScienceExample, dataScienceAssessmentPolicy, dataScienceCases, topicNames } from "../fixtures/recommendations/data-science/example";
import { expectAccessiblePage } from "../support/accessibility";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { assertHostedTestReadiness, isRunOwnedFixture } from "../support/hosted-project";
import { runHostedTestSql } from "../support/hosted-test-sql";
import { fixtureRow, publishDiagnosticFixture, publishStudentCourse, reviseStudentCourse } from "../support/student-learning-fixtures";

test.use({ trace: "off", screenshot: "off", video: "off" });

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/student$/);
}

const id = z.object({ id: z.uuid() });
const goal = "I want to learn Data Science with Python";
const completedFoundations = dataScienceCases.find((sample) => sample.key === "completed-foundations");
if (!completedFoundations) throw new Error("The reviewed Foundations completion fixture is missing.");

async function removePathFixtures(runId: string, student: { id: string; email: string }) {
  if (!isRunOwnedFixture(runId, student.email.split("@")[0])) throw new Error("Path cleanup requires a run-owned student.");
  const studentId = z.uuid().parse(student.id);
  await assertHostedTestReadiness();
  // The course fixture teardown needs the immutable path graph and its course references removed first.
  await runHostedTestSql(`
    do $fixture_paths$
    declare
      path_ids uuid[];
      job_ids uuid[];
    begin
      if not exists (select 1 from auth.users where id = '${studentId}' and starts_with(email, '${runId}-'))
      then raise exception 'Path cleanup student is outside the active test run'; end if;
      perform 1 from private.learning_paths where student_id = '${studentId}' order by id for update;
      select array_agg(id) into path_ids from private.learning_paths where student_id = '${studentId}';
      select array_agg(r.job_id) into job_ids from private.recommendation_requests r where r.path_id = any(path_ids);
      if exists (
        select 1 from public.processing_jobs j left join private.ai_budgets b on b.id = j.ai_budget_id
        where j.id = any(job_ids) and (j.owner_id <> '${studentId}' or j.kind <> 'recommendation' or b.simulated is distinct from true)
      ) then raise exception 'Path cleanup requires run-owned simulated recommendation jobs'; end if;
      perform pgmq.delete('recommendation', queue_message_id)
        from private.recommendation_requests where job_id = any(job_ids);
      delete from private.recommendation_requests where job_id = any(job_ids);
      delete from private.ai_calls where job_id = any(job_ids);
      delete from public.processing_jobs where id = any(job_ids);
      delete from private.path_turns where path_id = any(path_ids);
      update private.learning_paths set accepted_revision_id = null where id = any(path_ids);
      delete from private.path_edges e using private.path_revisions r where e.revision_id = r.id and r.path_id = any(path_ids);
      delete from private.path_nodes n using private.path_revisions r where n.revision_id = r.id and r.path_id = any(path_ids);
      delete from private.path_revisions where path_id = any(path_ids);
      delete from private.learning_paths where id = any(path_ids);
    end
    $fixture_paths$;
  `, "--yes");
}

test("FR-PATH-01–07 reviews, replaces and deletes paths through the mock worker on mobile", async ({ page, browser }) => {
  test.skip(process.env.ECSKWELA_TEST_RECOMMENDATION_MOCK !== "1", "Requires the guarded hosted recommendation mock worker and an available fixture diagnostic slot.");
  test.setTimeout(360_000);

  await withCourseAuthoringFixtures(async ({
    runId, owner, createAccount, createTopic, commissionDiagnostic, setDiagnosticAvailability, setCourseAvailability, password,
  }) => {
    const student = await createAccount("path-owner", "student");
    const other = await createAccount("other-student", "student");
    const interest = "Visualise public transport data with Python";
    const skill = "I can write Python loops";
    expect((await student.client.from("student_interests").insert({ text: interest })).error).toBeNull();
    expect((await student.client.from("student_claimed_skills").insert({ text: skill })).error).toBeNull();
    await commissionDiagnostic();
    const topics = { rows: await createTopic(topicNames.rows), mean: await createTopic(topicNames.mean), groups: await createTopic(topicNames.groups) };
    const example = buildDataScienceExample(topics);
    const specialisation = fixtureRow(await owner.client.from("specialisations").select("id").eq("slug", "data-science").single(), id);
    const policy = { required: true, policy: dataScienceAssessmentPolicy, specialisationId: specialisation.id };
    const foundations = await publishStudentCourse(owner.client, example.foundations.title, [], {
      ...policy, content: example.foundations, topicIds: [topics.rows, topics.mean],
    });
    const exploration = await publishStudentCourse(owner.client, example.exploration.title, [foundations.course_id], {
      ...policy, content: example.exploration, topicIds: [topics.groups, topics.mean],
    });
    // The mock may cite only released scores in its student-facing explanation.
    const diagnostic = await publishDiagnosticFixture(
      owner.client, `${runId}-${example.diagnostic.title}`, topics.rows, example.diagnostic.questions, "immediate",
    );
    await setDiagnosticAvailability(diagnostic.id);

    async function submitAssessment(
      client: typeof student.client, versionId: string, questions: typeof diagnostic.questions,
      answers: readonly boolean[], enrollmentId?: string,
    ) {
      const attempt = fixtureRow(await client.rpc("start_assessment_attempt", {
        p_version_id: versionId, p_enrollment_id: enrollmentId,
      }), id);
      expect(answers).toHaveLength(questions.length);
      for (const [position, question] of questions.entries()) {
        expect(await client.rpc("save_attempt_answer", {
          p_attempt_id: attempt.id, p_expected_answer_revision: position, p_question_id: question.id,
          p_selected_option_id: question.options[answers[position] ? 0 : 1].id,
        })).toMatchObject({ error: null, data: attempt.id });
      }
      expect((await client.rpc("finalize_assessment_attempt", {
        p_attempt_id: attempt.id, p_expected_answer_revision: questions.length,
      })).error).toBeNull();
    }

    try {
      await page.setViewportSize({ width: 375, height: 780 });
      await signIn(page, student.email, password);
      async function openRecommendations() {
        await page.getByRole("button", { name: "Open navigation", exact: true }).press("Enter");
        await page.getByRole("dialog", { name: "Student navigation", exact: true })
          .getByRole("link", { name: "AI recommendations", exact: true }).press("Enter");
        await expect(page).toHaveURL(/\/student\/recommendations$/);
      }
      await openRecommendations();
      await page.getByRole("button", { name: "Start a new conversation", exact: true }).click();
      await expect(page).toHaveURL(/\/student\/recommendations\/[0-9a-f-]+$/);
      const firstPath = page.url();
      const message = page.getByRole("textbox", { name: "Message", exact: true });
      const conversation = page.getByRole("log", { name: "Path conversation" });
      await expect(message).toBeVisible();
      await expect(page.getByRole("region", { name: "Path preview", exact: true })).toBeVisible();
      await expect(page.getByLabel("Interest", { exact: true })).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Save interest", exact: true })).toHaveCount(0);
      async function send(value: string) {
        const sent = conversation.getByText(value, { exact: true });
        const previousCount = await sent.count();
        const submit = page.getByRole("button", { name: "Send", exact: true });
        await message.fill(value);
        await expect(submit).toBeEnabled();
        await submit.press("Enter");
        await expect(sent).toHaveCount(previousCount + 1);
      }

      await send(goal);
      await expect(page).toHaveURL(/\/student\/recommendations\/[0-9a-f-]+$/);
      await expect(page.getByRole("button", { name: "New path", exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: "Go to diagnostic" })).toBeVisible();
      await page.reload();
      await expect(page.getByRole("link", { name: "Go to diagnostic" })).toBeVisible();
      await submitAssessment(student.client, diagnostic.id, diagnostic.questions, completedFoundations.diagnosticAnswers);
      const enrollment = fixtureRow(await student.client.rpc("enroll_in_course", {
        p_course_id: foundations.course_id, p_expected_version_id: foundations.id,
      }), id);
      for (const lesson of foundations.lessons) {
        expect((await student.client.rpc("confirm_lesson", { p_enrollment_id: enrollment.id, p_lesson_id: lesson.id })).error).toBeNull();
      }
      await submitAssessment(student.client, foundations.assessmentId, foundations.questions, completedFoundations.foundationsAnswers, enrollment.id);
      await expect.poll(async () => await student.client.from("course_completions").select("id").eq("enrollment_id", enrollment.id))
        .toMatchObject({ error: null, data: [expect.objectContaining({ id: expect.any(String) })] });

      await send("Hello");
      await expect(conversation.getByText(/Which computer science specialisation/)).toBeVisible();
      await expect(page.getByRole("button", { name: "Accept path" })).toHaveCount(0);
      const jobPoll = page.waitForRequest((request) => request.method() === "GET" && request.url().includes("/api/recommendations/paths/"));
      await send(goal);
      const firstJobUrl = (await jobPoll).url();
      const accept = page.getByRole("button", { name: "Accept path", exact: true });
      const pathPreview = page.getByRole("region", { name: "Data Science", exact: true });
      const savedStatus = pathPreview.getByText("Saved", { exact: true });
      await expect(accept).toBeVisible({ timeout: 65_000 });
      await expect(pathPreview).toContainText(`saved interest “${interest}”`);
      await expect(pathPreview).toContainText(`self-reported “${skill}”`);
      await expect(page).toHaveURL(firstPath);
      await page.getByRole("button", { name: "Path diagram", exact: true }).press("Enter");
      await page.getByRole("button", { name: /1\. Exploratory Data Analysis with Python/ }).press("Enter");
      await expect(page.getByRole("link", { name: exploration.title, exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Course list", exact: true }).press("Enter");
      const courses = page.getByRole("list", { name: "Course sequence" });
      await expect(courses.getByRole("listitem").first()).toContainText(exploration.title);
      await expect(courses.getByRole("listitem").first()).toContainText(/verified.*completion/i);
      const answersBefore = await conversation.getByText("Assistant", { exact: true }).count();
      const whyExploration = courses.getByRole("button", { name: /Why this course\? Exploratory/ });
      await expect(whyExploration).toBeEnabled();
      await whyExploration.press("Enter");
      await expect(conversation.getByText("Assistant", { exact: true })).toHaveCount(answersBefore + 1, { timeout: 20_000 });

      await page.getByRole("link", { name: "Saved paths", exact: true }).click();
      await expect(page).toHaveURL(/\/student\/paths$/);
      await expect(page.getByText("No saved paths yet.")).toBeVisible();
      await expect(page.getByRole("link", { name: "Continue preview", exact: true })).toHaveCount(0);
      await openRecommendations();
      await page.getByRole("region", { name: "Previous conversations" }).getByRole("link", { name: goal, exact: true }).click();
      await expect(conversation.getByText(goal, { exact: true }).first()).toBeVisible();
      await accept.click();
      await expect(page).toHaveURL(firstPath);
      await expect(savedStatus).toBeVisible();

      await send("I would like a Python refresher");
      const replace = page.getByRole("button", { name: "Replace saved path", exact: true });
      await expect(replace).toBeVisible({ timeout: 65_000 });
      await page.getByRole("button", { name: "Path diagram", exact: true }).click();
      const diagram = pathPreview.getByRole("group", { name: "Course diagram", exact: true });
      await diagram.getByRole("button", { name: `1. ${foundations.title}`, exact: true }).press("Enter");
      const selectedCourse = pathPreview.getByRole("region", { name: "Selected course", exact: true });
      await expect(selectedCourse.getByText("Optional practice", { exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Course list", exact: true }).click();
      await expect(courses.getByText("Optional practice", { exact: true })).toBeVisible();

      await page.getByRole("link", { name: "Saved paths", exact: true }).click();
      await page.getByRole("region", { name: "Saved paths" }).getByRole("link", { name: "Data Science", exact: true }).click();
      await expect(savedStatus).toBeVisible();
      await page.getByRole("button", { name: "View latest preview" }).click();
      await replace.click();
      await expect(savedStatus).toBeVisible();
      await page.reload();
      await expect(conversation.getByText("I would like a Python refresher", { exact: true })).toBeVisible();
      await expectAccessiblePage(page);

      for (const [caseKey, reason] of [
        ["weak-rows", /0 of 3.*record iteration/i],
        ["unknown-mean", /3 of 3.*calculating means is unknown/i],
      ] as const) {
        const sample = dataScienceCases.find(({ key }) => key === caseKey);
        if (!sample) throw new Error(`Missing reviewed Data Science case ${caseKey}.`);
        const candidate = await createAccount(caseKey, "student");
        const candidatePage = await browser.newPage({ baseURL: new URL(firstPath).origin });
        try {
          await submitAssessment(candidate.client, diagnostic.id, diagnostic.questions, sample.diagnosticAnswers);
          await signIn(candidatePage, candidate.email, password);
          await candidatePage.getByRole("link", { name: "Recommended path" }).click();
          await candidatePage.getByRole("button", { name: "Start a new conversation", exact: true }).click();
          await candidatePage.getByRole("textbox", { name: "Message", exact: true }).fill(goal);
          await candidatePage.getByRole("button", { name: "Send", exact: true }).click();

          const acceptCandidate = candidatePage.getByRole("button", { name: "Accept path", exact: true });
          await expect(acceptCandidate).toBeVisible({ timeout: 65_000 });
          await candidatePage.getByRole("button", { name: "Course list", exact: true }).click();
          const candidateCourses = candidatePage.getByRole("list", { name: "Course sequence" });
          await expect(candidateCourses.getByRole("heading")).toHaveText([foundations.title, exploration.title]);
          await expect(candidateCourses.getByRole("listitem").first()).toContainText(reason);
          await expect(candidateCourses.getByText(`${foundations.title} (still to complete)`, { exact: true })).toBeVisible();

          await acceptCandidate.click();
          const candidatePath = candidatePage.getByRole("region", { name: "Data Science", exact: true });
          await expect(candidatePath.getByText("Saved", { exact: true })).toBeVisible();
          await candidatePage.getByRole("link", { name: "Saved paths", exact: true }).click();
          await candidatePage.getByRole("region", { name: "Saved paths" })
            .getByRole("link", { name: "Data Science", exact: true }).click();
          await candidatePage.getByRole("button", { name: "Path diagram", exact: true }).click();
          await expect(candidatePage.getByRole("button", { name: `1. ${foundations.title}`, exact: true })).toBeVisible();
          await expect(candidatePage.getByRole("button", { name: `2. ${exploration.title}`, exact: true })).toBeVisible();
          await candidatePage.getByRole("button", { name: "Course list", exact: true }).click();
          await expect(candidateCourses.getByRole("heading")).toHaveText([foundations.title, exploration.title]);
        } finally {
          await candidatePage.close();
          await removePathFixtures(runId, candidate);
        }
      }

      await send("I would like another Data Science refresher");
      await expect(replace).toBeVisible({ timeout: 65_000 });
      await setCourseAvailability(exploration.course_id, "archived");
      await replace.click();
      await expect(page.getByRole("button", { name: "Request fresh preview" })).toBeVisible();
      await page.getByRole("button", { name: "View saved path" }).click();
      await expect(savedStatus).toBeVisible();
      await page.getByRole("button", { name: "Course list", exact: true }).click();
      await expect(courses.getByRole("listitem").filter({ hasText: exploration.title })).toContainText("Unavailable");
      await courses.getByRole("link", { name: exploration.title, exact: true }).click();
      await expect(page.getByText("This course is currently unavailable for enrollment.")).toBeVisible();
      await page.goto(firstPath);

      const otherPage = await browser.newPage({ baseURL: new URL(firstPath).origin });
      try {
        await signIn(otherPage, other.email, password);
        const denied = await otherPage.request.get(firstJobUrl);
        expect(denied.status()).toBe(404);
        expect(await denied.json()).toEqual({ status: "not_found" });
        await otherPage.goto(firstPath);
        await expect(otherPage.getByRole("heading", { name: "404", exact: true })).toBeVisible();
        await expect(otherPage.getByRole("log", { name: "Path conversation" })).toHaveCount(0);
      } finally {
        await otherPage.close();
      }

      await openRecommendations();
      await page.getByRole("button", { name: "Start a new conversation", exact: true }).click();
      await expect(message).toBeVisible();
      await expect(message).toHaveValue("");
      await expect(conversation.getByText("I would like a Python refresher", { exact: true })).toHaveCount(0);
      await send("What can I study?");
      await expect(page).toHaveURL(/\/student\/recommendations\/[0-9a-f-]+$/);
      await expect(page).not.toHaveURL(firstPath);
      await page.goto(firstPath);
      await page.getByRole("button", { name: "Delete path", exact: true }).click();
      await page.getByRole("dialog", { name: "Delete path" }).getByRole("button", { name: "Delete path", exact: true }).click();
      await expect(page.getByText("No saved paths yet.")).toBeVisible();
      const completion = await student.client.from("course_completions").select("id").eq("enrollment_id", enrollment.id);
      expect(completion).toMatchObject({ error: null, data: [expect.objectContaining({ id: expect.any(String) })] });
    } finally {
      await removePathFixtures(runId, student);
    }
  });
});

test("FR-PATH-01 opens a new chat separately and resumes an unfinished one", async ({ page }) => {
  test.setTimeout(120_000);
  await withCourseAuthoringFixtures(async ({ runId, createAccount, password }) => {
    const student = await createAccount("chat-restart", "student");
    try {
      await signIn(page, student.email, password);
      const nav = page.getByRole("navigation", { name: "Student", exact: true });
      const recommendations = nav.getByRole("link", { name: "AI recommendations", exact: true });
      const message = page.getByRole("textbox", { name: "Message", exact: true });
      const send = page.getByRole("button", { name: "Send", exact: true });
      const conversation = page.getByRole("log", { name: "Path conversation" });

      const history = page.getByRole("region", { name: "Previous conversations" });
      await recommendations.click();
      await expect(history.getByText("No conversations yet.")).toBeVisible();
      await page.getByRole("button", { name: "Start a new conversation", exact: true }).click();
      await expect(page.getByRole("region", { name: "Path preview", exact: true })).toBeVisible();
      const firstPath = page.url();
      await message.fill("Hello");
      await send.click();
      await expect(conversation.getByText("Hello", { exact: true })).toBeVisible({ timeout: 20_000 });
      await expect(page).toHaveURL(firstPath);
      await nav.getByRole("link", { name: "Learning paths", exact: true }).click();
      await expect(page.getByText("No saved paths yet.")).toBeVisible();
      await recommendations.click();
      await expect(page).toHaveURL(/\/student\/recommendations$/);
      await history.getByRole("link", { name: "Hello", exact: true }).click();
      await expect(conversation.getByText("Hello", { exact: true })).toBeVisible();

      await page.getByRole("button", { name: "New path", exact: true }).click();
      await expect(page).not.toHaveURL(firstPath);
      await expect(page.getByRole("region", { name: "Path preview", exact: true })).toBeVisible();
      const secondPath = page.url();
      await expect(message).toHaveValue("");
      await message.fill("What can I study?");
      await send.click();
      await expect(conversation.getByText("What can I study?", { exact: true })).toBeVisible({ timeout: 20_000 });
      await expect(page).toHaveURL(secondPath);
      await expect(conversation.getByText("Hello", { exact: true })).toHaveCount(0);
      await recommendations.click();
      await expect(history.getByRole("link")).toHaveText(["What can I study?", "Hello"]);
      await history.getByRole("link", { name: "What can I study?", exact: true }).click();

      await page.getByRole("button", { name: "Delete path", exact: true }).click();
      await page.getByRole("dialog", { name: "Delete path" }).getByRole("button", { name: "Delete path", exact: true }).click();
      await expect(page).toHaveURL(/\/student\/paths$/);
      await recommendations.click();
      await expect(page).toHaveURL(/\/student\/recommendations$/);
      await history.getByRole("link", { name: "Hello", exact: true }).click();
      await expect(conversation.getByText("Hello", { exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Delete path", exact: true }).click();
      await page.getByRole("dialog", { name: "Delete path" }).getByRole("button", { name: "Delete path", exact: true }).click();
      await expect(page).toHaveURL(/\/student\/paths$/);
      await recommendations.click();
      await expect(page).toHaveURL(/\/student\/recommendations$/);
      await expect(history.getByText("No conversations yet.")).toBeVisible();
    } finally {
      await removePathFixtures(runId, student);
    }
  });
});

test("FR-PATH-05 confirms the new published version before enrolling from a path link", async ({ page }) => {
  test.setTimeout(120_000);
  await withCourseAuthoringFixtures(async ({ runId, owner, password, createAccount }) => {
    const student = await createAccount("version-confirmation", "student");
    const course = await publishStudentCourse(owner.client, `${runId} Recommended course`);
    const revision = await reviseStudentCourse(owner.client, course, `${runId} Updated course`);
    await signIn(page, student.email, password);
    const recommendations = page.getByRole("navigation", { name: "Student", exact: true })
      .getByRole("link", { name: "AI recommendations", exact: true });
    await recommendations.click();
    await expect(page).toHaveURL(/\/student\/recommendations$/);
    await expect(page.getByRole("button", { name: "Start a new conversation", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "New path", exact: true })).toHaveCount(0);
    await expect(recommendations).toHaveAttribute("aria-current", "page");
    await page.setViewportSize({ width: 375, height: 780 });
    await page.getByRole("button", { name: "Open navigation", exact: true }).click();
    const drawer = page.getByRole("dialog", { name: "Student navigation", exact: true });
    await expect(drawer.getByRole("link", { name: "AI recommendations", exact: true })).toHaveAttribute("aria-current", "page");
    await drawer.getByRole("link", { name: "Learning paths", exact: true }).click();
    await expect(page).toHaveURL(/\/student\/paths$/);
    await page.goto(`/student/courses/${course.course_id}?recommendedVersion=${course.id}`);
    await expect(page.getByText(/The course version in your path has changed/)).toBeVisible();
    expect(await student.client.from("enrollments").select("id").eq("course_id", course.course_id))
      .toMatchObject({ error: null, data: [] });
    await page.getByRole("button", { name: "Confirm enrollment" }).press("Enter");
    await expect(page).toHaveURL(/\/learn$/, { timeout: 20_000 });
    expect(await student.client.from("enrollments").select("course_version_id").eq("course_id", course.course_id))
      .toMatchObject({ error: null, data: [{ course_version_id: revision.id }] });
  });
});
