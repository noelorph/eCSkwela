import { expect, test, type Page } from "@playwright/test";
import { expectAccessiblePage } from "../support/accessibility";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { publishStudentCourse } from "../support/student-learning-fixtures";

test.use({ actionTimeout: 15_000, trace: "off", screenshot: "off", video: "off" });

async function signIn(page: Page, email: string, password: string, role: "student" | "professor"): Promise<void> {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${role}$`));
}

test("FR-ROLE-02 / FR-LEARN-04/05 show stored progress and award one badge after the prerequisite", async ({ page, browser, baseURL }) => {
  test.setTimeout(240_000);
  await withCourseAuthoringFixtures(async ({ runId, password, owner, createAccount, setCourseAvailability }) => {
    const student = await createAccount("progress-learner", "student");
    const professorOther = await createAccount("progress-other-professor", "professor");
    const prerequisite = await publishStudentCourse(owner.client, `${runId}-Prerequisite`);
    const course = await publishStudentCourse(owner.client, `${runId}-Applied progress`, [prerequisite.course_id], { required: true });
    const coursePath = `/student/courses/${course.course_id}`;
    const prerequisitePath = `/student/courses/${prerequisite.course_id}`;
    const professorPath = `/professor/progress/${course.course_id}`;
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const link = (name: string) => page.getByRole("link", { name, exact: true });
    const heading = (name: string) => page.getByRole("heading", { name, exact: true });
    const checklist = page.getByRole("region", { name: "Completion checklist" });
    const item = (title: string) => checklist.getByRole("listitem").filter({ hasText: title });
    const badge = (current: Page) => current.getByRole("article").filter({ hasText: "Course completion badge" })
      .filter({ has: current.getByRole("heading", { name: course.title, exact: true }) });

    await signIn(page, student.email, password, "student");
    await page.goto(coursePath);
    await expect(heading(course.title)).toBeVisible();
    await button("Enroll").click();
    await expect(page).toHaveURL(new RegExp(`${coursePath}/learn$`));
    for (const lesson of course.lessons.filter(({ required_for_completion }) => required_for_completion)) {
      await page.goto(`${coursePath}/learn?lesson=${lesson.id}`);
      await expect(heading(lesson.title)).toBeVisible();
      await button("Mark lesson complete").click();
      await expect(page.getByText("Lesson complete.", { exact: true })).toBeVisible();
    }
    await button("Start assessment").click();
    await expect(page).toHaveURL(/\/student\/attempts\/[0-9a-f-]+$/);
    await expect(heading("Question 1 of 1")).toBeVisible();
    await page.getByRole("radio", { name: "True", exact: true }).check();
    await button("Review answers").click();
    await expect(heading("Review answers")).toBeVisible();
    await expect(button("Submit answers")).toBeEnabled();
    await button("Submit answers").click();
    await expect(page.getByText("Passed", { exact: true })).toBeVisible();
    await page.goto(`${coursePath}/progress`);
    await expect(item("Learning foundations")).toHaveText(/Complete/);
    await expect(item("Further reading")).toHaveCount(0);
    await expect(item("Understanding the foundations")).toHaveText(/Passed/);
    await expect(item(prerequisite.title)).toHaveText(/To do/);
    await expect(badge(page)).toHaveCount(0);
    await expectAccessiblePage(page);

    const professorContext = await browser.newContext({ baseURL });
    const unrelatedContext = await browser.newContext({ baseURL });
    professorContext.setDefaultTimeout(15_000);
    unrelatedContext.setDefaultTimeout(15_000);
    try {
      const professor = await professorContext.newPage();
      await signIn(professor, owner.email, password, "professor");
      await professor.goto(`/professor/courses/${course.id}`);
      await professor.getByRole("link", { name: "Course progress", exact: true }).click();
      await expect(professor).toHaveURL(new RegExp(`${professorPath}$`));
      const summary = professor.getByRole("region", { name: "Enrollment summary" });
      const roster = professor.getByRole("region", { name: "Student roster" });
      const enrolledStudent = roster.getByRole("listitem")
        .filter({ has: professor.getByRole("heading", { name: "Course authoring fixture progress-learner", exact: true }) });
      const count = (name: string) => summary.getByText(name, { exact: true }).locator("..").locator("dd");
      await expect(count("Enrolled")).toHaveText("1");
      await expect(count("In progress")).toHaveText("1");
      await expect(count("Completed")).toHaveText("0");
      await expect(enrolledStudent.getByText("In progress", { exact: true })).toBeVisible();

      await item(prerequisite.title).getByRole("link", { name: prerequisite.title }).click();
      await expect(page).toHaveURL(new RegExp(`${prerequisitePath}$`));
      await expect(heading(prerequisite.title)).toBeVisible();
      await button("Enroll").click();
      await expect(page).toHaveURL(new RegExp(`${prerequisitePath}/learn$`));
      for (const lesson of prerequisite.lessons.filter(({ required_for_completion }) => required_for_completion)) {
        await page.goto(`${prerequisitePath}/learn?lesson=${lesson.id}`);
        await expect(heading(lesson.title)).toBeVisible();
        await button("Mark lesson complete").click();
        await expect(page.getByText("Lesson complete.", { exact: true })).toBeVisible();
      }

      await page.goto(`${coursePath}/progress`);
      await expect(item(prerequisite.title)).toHaveText(/Complete/);
      await expect(badge(page)).toHaveCount(1);
      const badgeTime = badge(page).locator("time");
      await expect(badgeTime).toHaveAttribute("datetime", /\d{4}-\d{2}-\d{2}T/);
      const completionDate = await badgeTime.getAttribute("datetime");
      await link("Student home").click();
      await expect(badge(page)).toHaveCount(1);
      expect(await badge(page).locator("time").getAttribute("datetime")).toBe(completionDate);

      await professor.reload();
      await expect(enrolledStudent.getByText("Completed", { exact: true })).toBeVisible();
      await expect(count("Enrolled")).toHaveText("1");
      await expect(count("In progress")).toHaveText("0");
      await expect(count("Completed")).toHaveText("1");
      await expectAccessiblePage(professor);
      const unrelated = await unrelatedContext.newPage();
      await signIn(unrelated, professorOther.email, password, "professor");
      await unrelated.goto(professorPath);
      await expect(unrelated.getByRole("heading", { name: "404", exact: true })).toBeVisible();
      await expect(unrelated.getByRole("region", { name: "Student roster" })).toHaveCount(0);
      await expect(unrelated.getByText("Course authoring fixture progress-learner", { exact: true })).toHaveCount(0);

      await setCourseAvailability(course.course_id, "unpublished");
      await page.goto(`${coursePath}/progress`);
      await expect(badge(page)).toHaveCount(1);
      await expect(page.getByRole("link", { name: /Understanding the foundations.*Attempt 1/ })).toBeVisible();
      await expect(page.getByRole("link", { name: "Learning foundations" })).toHaveCount(0);
    } finally {
      await unrelatedContext.close();
      await professorContext.close();
    }
  });
});
