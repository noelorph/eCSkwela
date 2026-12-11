import { expect, test, type Page, type Request } from "@playwright/test";
import { expectAccessiblePage, expectControlAtDoubleZoom } from "../support/accessibility";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { publishStudentCourse, reviseStudentCourse } from "../support/student-learning-fixtures";

test.use({ trace: "off", screenshot: "off", video: "off" });

async function signIn(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/student$/);
}

test("FR-LEARN-01/02 browse, save, enroll and resume the pinned course after signing in again", async ({ page }) => {
  test.setTimeout(240_000);
  await withCourseAuthoringFixtures(async ({ runId, password, owner, createAccount, setCourseAvailability }) => {
    const student = await createAccount("browser-learner", "student");
    const prerequisite = await publishStudentCourse(owner.client, `${runId}-Introduction`);
    const course = await publishStudentCourse(owner.client, `${runId}-Applied study`, [prerequisite.course_id]);
    const coursePath = `/student/courses/${course.course_id}`;
    const heading = (name: string) => page.getByRole("heading", { name, exact: true });
    const link = (name: string) => page.getByRole("link", { name, exact: true });
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const [foundation, practice, furtherReading] = course.lessons;

    await test.step("Bookmark a published course and find it through the dashboard Saved entry", async () => {
      await signIn(page, student.email, password);
      await expect(heading("Diagnostic")).toBeVisible();
      await expect(link("Browse courses")).toHaveAttribute("data-phase-one-action", "primary");
      await link("Browse courses").click();
      const card = page.getByRole("listitem").filter({ has: link(course.title) });
      await expect(card.getByText(course.summary, { exact: true })).toBeVisible();
      await card.getByRole("button", { name: `Save course (${course.title})`, exact: true }).click();
      await expect(card.getByRole("button", { name: `Remove from saved courses (${course.title})`, exact: true })).toBeVisible();
      await expect(card.getByText("Enrolled", { exact: true })).toHaveCount(0);
      const tabs = page.getByRole("navigation", { name: "Course catalogue" });
      const catalogueRequests: string[] = [];
      const catalogueReads: string[] = [];
      const recordCatalogueNavigation = (request: Request) => {
        const headers = request.headers();
        if (request.method() === "POST" && headers["next-action"] && request.postData()?.includes('"view":')) {
          catalogueReads.push(request.url());
        }
        if (new URL(request.url()).pathname === "/student/courses" &&
          (request.isNavigationRequest() || (headers.rsc === "1" && !headers["next-router-prefetch"]))) {
          catalogueRequests.push(request.url());
        }
      };
      page.on("request", recordCatalogueNavigation);
      try {
        await tabs.getByRole("link", { name: "Saved", exact: true }).click();
        await expect(page).toHaveURL(/\/student\/courses\?view=saved$/);
        await expect(link(course.title)).toBeVisible();
        await tabs.getByRole("link", { name: "Enrolled", exact: true }).click();
        await expect(page).toHaveURL(/\/student\/courses$/);
        await expect(link(course.title)).toHaveCount(0);
        await tabs.getByRole("link", { name: "All courses", exact: true }).click();
        await expect(page).toHaveURL(/\/student\/courses\?view=all$/);
        await expect(link(course.title)).toBeVisible();
        await page.goBack();
        await expect(tabs.getByRole("link", { name: "Enrolled", exact: true })).toHaveAttribute("aria-current", "page");
        await expect(page.getByText("You have no enrolled courses in the catalogue.", { exact: false })).toBeVisible();
        const readsBeforeRevisit = catalogueReads.length;
        await tabs.getByRole("link", { name: "All courses", exact: true }).click();
        await expect(link(course.title)).toBeVisible();
        await tabs.getByRole("link", { name: "Saved", exact: true }).click();
        await expect(link(course.title)).toBeVisible();
        expect(catalogueReads).toHaveLength(readsBeforeRevisit);
        const sidebar = page.getByRole("navigation", { name: "Student", exact: true }).filter({ visible: true });
        await sidebar.getByRole("link", { name: "Courses", exact: true }).click();
        await expect(page).toHaveURL(/\/student\/courses$/);
        await expect(page.getByText("You have no enrolled courses in the catalogue.", { exact: false })).toBeVisible();
        await sidebar.getByRole("link", { name: "Saved", exact: true }).click();
        await expect(page).toHaveURL(/\/student\/courses\?view=saved$/);
        await expect(link(course.title)).toBeVisible();
        expect(catalogueReads).toHaveLength(readsBeforeRevisit);
        await expect(catalogueRequests).toEqual([]);
      } finally {
        page.off("request", recordCatalogueNavigation);
      }
      await link("Home").click();
      const savedValidation = page.waitForResponse((response) =>
        new URL(response.url()).pathname === "/student/courses" &&
        response.request().method() === "POST" &&
        response.request().postData()?.includes('"view":"saved"') === true &&
        response.ok(),
      );
      await link("Saved courses").click();
      expect(await (await savedValidation).text()).toContain('"status":"unchanged"');
      await expect(heading("Saved courses")).toBeVisible();
      await expect(link(course.title)).toBeVisible();
      await expect(link(prerequisite.title)).toHaveCount(0);
      await expectAccessiblePage(page);
    });

    await test.step("Enroll and study with an unfinished diagnostic and outstanding prerequisites", async () => {
      await link(course.title).click();
      const prerequisites = page.getByRole("region", { name: "Prerequisites" });
      await expect(prerequisites.getByRole("link", { name: prerequisite.title, exact: true })).toBeVisible();
      await expect(prerequisites.getByText("To do", { exact: true })).toBeVisible();
      await expect(prerequisites.getByText("You can enroll and study now. Complete the prerequisites to finish this course.", { exact: true })).toBeVisible();
      await expectAccessiblePage(page);
      await button("Enroll").click();
      await expect(page).toHaveURL(new RegExp(`${coursePath}/learn$`));
      await expect(heading(foundation.title)).toBeVisible();
      await expect(heading(practice.title)).toHaveCount(0);
      await expect(page.getByText("fundamentals", { exact: true })).toBeVisible();
      await expect(button("Start assessment")).toBeEnabled();
      await expectControlAtDoubleZoom(page, button("Mark lesson complete"));

      await link("Next").click();
      await expect(heading(practice.title)).toBeFocused();
      await link("Previous").click();
      await expect(heading(foundation.title)).toBeFocused();
      await button("Mark lesson complete").click();
      await expect(page.getByText("Lesson complete.", { exact: true })).toBeVisible();
      const outline = page.getByRole("navigation", { name: "Lesson outline" });
      await outline.getByRole("link", { name: furtherReading.title, exact: true }).click();
      await expect(heading(furtherReading.title)).toBeFocused();
      await expect(button("Mark lesson complete")).toHaveCount(0);
      await expectAccessiblePage(page);
    });

    await test.step("Remove the bookmark while keeping enrollment and resume the original version", async () => {
      await page.goto("/student");
      await expect(heading("Continue learning")).toBeVisible();
      await link("Saved courses").click();
      const savedCard = page.getByRole("listitem").filter({ has: link(course.title) });
      await expect(savedCard.getByText("Enrolled", { exact: true })).toBeVisible();
      await savedCard.getByRole("button", { name: `Remove from saved courses (${course.title})`, exact: true }).click();
      await expect(page.getByText("You have no saved courses.", { exact: true })).toBeVisible();
      await expect(heading("Saved courses")).toBeFocused();
      const enrollment = await student.client.from("enrollments").select("id, course_version_id").eq("course_id", course.course_id).single();
      expect(enrollment).toMatchObject({ error: null, data: { course_version_id: course.id } });
      expect(await student.client.from("course_bookmarks").select("course_id").eq("course_id", course.course_id))
        .toMatchObject({ error: null, data: [] });

      const revised = await reviseStudentCourse(owner.client, course, `${course.title} revised`);
      await page.getByRole("button", { name: /Account menu/ }).click();
      await button("Sign out").click();
      await expect(page).toHaveURL(/\/sign-in$/);
      await signIn(page, student.email, password);
      await expect(heading(course.title)).toBeVisible();
      await expect(heading(revised.title)).toHaveCount(0);
      await link("Continue learning").click();
      await expect(page).toHaveURL(new RegExp(`${coursePath}/learn\\?lesson=${practice.id}$`));
      await expect(heading(practice.title)).toBeVisible();
      await page.getByRole("navigation", { name: "Lesson outline" }).getByRole("link", { name: /Learning foundations/ }).click();
      await expect(heading(foundation.title)).toBeVisible();
      await expect(page.getByText("Lesson complete.", { exact: true })).toBeVisible();
    });

    await test.step("FR-COURSE-07 show archived availability while preserving pinned study and progress", async () => {
      const archivedNotice = page.getByRole("paragraph")
        .filter({ hasText: /Archived\..*New enrollments are closed\..*continue learning in your enrolled version/i });
      const enrolledVersion = page.getByRole("paragraph").filter({ hasText: /^Enrolled in version 1$/ });
      await setCourseAvailability(course.course_id, "archived");
      await page.goto(coursePath);
      await expect(heading(course.title)).toBeVisible();
      await expect(enrolledVersion).toBeVisible();
      await expect.soft(archivedNotice, "Archived notice on course details").toBeVisible();
      await expect(button("Enroll")).toHaveCount(0);
      await expect(link("Continue learning")).toBeVisible();
      await expectAccessiblePage(page);

      await link("Course progress").click();
      await expect(page).toHaveURL(`${coursePath}/progress`);
      await expect(heading("Course progress")).toBeVisible();
      await expect(heading(course.title)).toBeVisible();
      await expect(enrolledVersion).toBeVisible();
      await expect.soft(archivedNotice, "Archived notice on course progress").toBeVisible();
      const checklist = page.getByRole("region", { name: "Completion checklist" });
      const confirmedLesson = checklist.getByRole("listitem").filter({ has: link(foundation.title) });
      await expect(confirmedLesson.getByText("Complete", { exact: true })).toBeVisible();
      await expect(checklist.getByRole("link", { name: practice.title, exact: true }))
        .toHaveAttribute("href", `${coursePath}/learn?lesson=${practice.id}`);
      await expectAccessiblePage(page);

      await page.goBack();
      await expect(page).toHaveURL(coursePath);
      await link("Continue learning").click();
      await expect(page).toHaveURL(new RegExp(`${coursePath}/learn\\?lesson=${practice.id}$`));
      await expect(heading(practice.title)).toBeVisible();
      await button("Mark lesson complete").click();
      await expect(page.getByRole("status").filter({ hasText: /^Lesson complete\.$/ })).toBeVisible();
    });

    await test.step("Pause study and remove an unavailable bookmark without opening that course", async () => {
      expect(await student.client.rpc("set_course_bookmark", { p_course_id: prerequisite.course_id, p_saved: true }))
        .toMatchObject({ error: null, data: true });
      await setCourseAvailability(prerequisite.course_id, "unpublished");
      await setCourseAvailability(course.course_id, "unpublished");
      await page.goto(`${coursePath}/learn?lesson=${foundation.id}`);
      await expect(page).toHaveURL(new RegExp(`${coursePath}$`));
      await expect(heading(course.title)).toBeVisible();
      await expect(page.getByText("Study is paused for this course. Your enrollment and learning records are saved.", { exact: true })).toBeVisible();
      await expect(heading(foundation.title)).toHaveCount(0);
      await expect(link("Continue learning")).toHaveCount(0);
      await page.goto(`${coursePath}/progress`);
      await expect(page.getByText("Study is paused for this course. Your enrollment and learning records are saved.", { exact: true })).toBeVisible();
      await expect(page.getByText("Course in progress", { exact: true })).toHaveCount(0);
      await expect(page.getByText("Enrolled", { exact: true })).toHaveCount(0);

      await page.goto("/student/courses?view=saved");
      const unavailable = page.getByRole("listitem").filter({ has: heading("Unavailable course") });
      await expect(unavailable).toBeVisible();
      await expect(unavailable.getByRole("link")).toHaveCount(0);
      await expect(unavailable.getByText(prerequisite.title)).toHaveCount(0);
      await expectAccessiblePage(page);
      await unavailable.getByRole("button", { name: "Remove unavailable bookmark", exact: true }).click();
      await expect(page.getByText("You have no saved courses.", { exact: true })).toBeVisible();
      await expect(heading("Saved courses")).toBeFocused();
    });
  });
});
