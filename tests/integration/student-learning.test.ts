import { createClient as createApiClient } from "@supabase/supabase-js";
import { expect, test, vi } from "vitest";
import { z } from "zod";
import { listStudentBadges } from "@/src/features/learning/progress/queries/list-student-badges.server";
import { readStudentCourse } from "@/src/features/courses/catalogue/queries/get-student-course.server";
import { listStudentCourses } from "@/src/features/courses/catalogue/queries/list-student-courses.server";
import { listStudentEnrollments } from "@/src/features/learning/enrollment/queries/list-student-enrollments.server";
import { listStudentSavedCourses } from "@/src/features/learning/enrollment/queries/list-student-saved-courses.server";
import { readStudentAttempt } from "@/src/features/assessments/queries/get-student-attempt.server";
import { readStudentStudy } from "@/src/features/learning/study/queries/read-student-study.server";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { createClient } from "@/src/infrastructure/supabase/server";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { assertHostedTestConfiguration } from "../support/hosted-project";
import { fixtureRow, publishStudentCourse, reviseStudentCourse } from "../support/student-learning-fixtures";

vi.mock("server-only", () => ({}));
vi.mock("@/src/infrastructure/supabase/server", () => ({ createClient: vi.fn(), hasAuthSessionCookie: async () => false }));

const idSchema = z.object({ id: z.uuid() });
const enrollmentSchema = idSchema.extend({ course_id: z.uuid(), course_version_id: z.uuid() });
const progressSchema = z.object({ enrollment_id: z.uuid(), course_version_id: z.uuid(), lesson_id: z.uuid(), confirmed_at: z.string() });

test("FR-LEARN-01/02 preserve pinned study, bookmark independence, and current student access", async () => {
  await withCourseAuthoringFixtures(async ({ runId, password, owner, createAccount, setCourseAvailability }) => {
    const student = await createAccount("learner", "student");
    const other = await createAccount("new-learner", "student");
    const late = await createAccount("late-learner", "student");
    const prerequisite = await publishStudentCourse(owner.client, `${runId}-Foundations`);
    const course = await publishStudentCourse(owner.client, `${runId}-Applied learning`, [prerequisite.course_id]);
    const courseId = course.course_id;
    const enrollArgs = { p_course_id: courseId, p_expected_version_id: course.id };
    const bookmarkArgs = { p_course_id: courseId };
    const prerequisiteStatus = { course_id: prerequisite.course_id, title: prerequisite.title, completed: false };
    vi.mocked(createClient).mockResolvedValue(student.client);

    expect(await listStudentCourses()).toContainEqual(expect.objectContaining({
      id: courseId, title: course.title, version_id: course.id, saved: false, enrolled: false,
    }));
    expect(await listStudentEnrollments()).toEqual([]);
    expect(await readStudentCourse(courseId)).toMatchObject({ prerequisites: [prerequisiteStatus], enrolled: false });
    expect(await readStudentStudy(courseId)).toBeNull();
    expect((await owner.client.rpc("enroll_in_course", enrollArgs)).error?.code).toBe("42501");
    expect(await student.client.from("assessment_attempts").select("id").eq("purpose", "diagnostic"))
      .toMatchObject({ error: null, data: [] });
    expect(await student.client.rpc("set_course_bookmark", { ...bookmarkArgs, p_saved: true }))
      .toMatchObject({ error: null, data: true });
    expect(await listStudentCourses()).toContainEqual(expect.objectContaining({ id: courseId, saved: true, enrolled: false }));
    expect(await listStudentSavedCourses()).toEqual([expect.objectContaining({ id: courseId, title: course.title, enrolled: false })]);
    expect(await listStudentEnrollments()).toEqual([]);

    const concurrentEnrollments = await Promise.all([
      student.client.rpc("enroll_in_course", enrollArgs), student.client.rpc("enroll_in_course", enrollArgs),
    ]);
    const [enrollment, repeatedEnrollment] = concurrentEnrollments.map((result) => fixtureRow(result, enrollmentSchema));
    expect(enrollment).toEqual(repeatedEnrollment);
    expect(enrollment.course_version_id).toBe(course.id);
    expect(await student.client.from("enrollments").select("id, course_id, course_version_id").eq("course_id", courseId))
      .toMatchObject({ error: null, data: [enrollment] });
    expect(await student.client.rpc("set_course_bookmark", { ...bookmarkArgs, p_saved: false }))
      .toMatchObject({ error: null, data: false });
    expect(await listStudentCourses()).toContainEqual(expect.objectContaining({ id: courseId, saved: false, enrolled: true }));

    const first = course.lessons[0];
    const second = course.lessons[1];
    const confirmArgs = { p_enrollment_id: enrollment.id, p_lesson_id: first.id };
    expect((await other.client.rpc("confirm_lesson", confirmArgs)).error?.code).toBe("42501");
    expect(await other.client.from("enrollments").select("id").eq("id", enrollment.id)).toMatchObject({ error: null, data: [] });
    expect((await student.client.rpc("confirm_lesson", { ...confirmArgs, p_lesson_id: prerequisite.lessons[0].id })).error?.code)
      .toBe("42501");
    expect((await student.client.rpc("confirm_lesson", { ...confirmArgs, p_lesson_id: course.lessons[2].id })).error?.code)
      .toBe("42501");
    const concurrentConfirmations = await Promise.all([
      student.client.rpc("confirm_lesson", confirmArgs), student.client.rpc("confirm_lesson", confirmArgs),
    ]);
    const [confirmation, repeatedConfirmation] = concurrentConfirmations.map((result) => fixtureRow(result, progressSchema));
    expect(confirmation).toEqual(repeatedConfirmation);
    expect(await student.client.from("lesson_progress").select("enrollment_id, course_version_id, lesson_id, confirmed_at")
      .eq("enrollment_id", enrollment.id)).toMatchObject({ error: null, data: [confirmation] });
    expect(await readStudentStudy(courseId)).toMatchObject({ prerequisites: [prerequisiteStatus], resume_lesson_id: second.id });

    const attempt = fixtureRow(await student.client.rpc("start_assessment_attempt", {
      p_version_id: course.assessmentId, p_enrollment_id: enrollment.id,
    }), idSchema.extend({ answer_revision: z.literal(0) }));
    expect((await student.client.rpc("save_attempt_answer", {
      p_attempt_id: attempt.id, p_expected_answer_revision: attempt.answer_revision,
      p_question_id: course.questionId, p_selected_option_id: course.correctOptionId,
    })).error).toBeNull();
    expect((await student.client.rpc("finalize_assessment_attempt", {
      p_attempt_id: attempt.id, p_expected_answer_revision: 1,
    })).error).toBeNull();
    expect((await student.client.rpc("confirm_lesson", { ...confirmArgs, p_lesson_id: second.id })).error).toBeNull();
    expect(await listStudentBadges()).toEqual([]);

    const revised = await reviseStudentCourse(owner.client, course, `${course.title} revised`);
    expect(await listStudentCourses()).toContainEqual(expect.objectContaining({ id: courseId, version_id: revised.id, title: revised.title }));
    expect(await listStudentEnrollments()).toEqual([expect.objectContaining({ id: courseId, version_id: course.id, title: course.title })]);
    expect(await readStudentStudy(courseId)).toMatchObject({ course: { version_id: course.id }, lessons: [
      expect.objectContaining({ id: first.id, confirmed: true }), expect.objectContaining({ id: second.id, confirmed: true }),
      expect.objectContaining({ id: course.lessons[2].id, confirmed: false }),
    ] });
    expect((await student.client.rpc("confirm_lesson", { ...confirmArgs, p_lesson_id: revised.lessons[0].id })).error?.code).toBe("42501");
    const updatedArgs = { ...enrollArgs, p_expected_version_id: revised.id };
    expect(fixtureRow(await student.client.rpc("enroll_in_course", updatedArgs), enrollmentSchema)).toEqual(enrollment);
    expect(await other.client.rpc("enroll_in_course", enrollArgs)).toMatchObject({ status: 409, error: { code: "PT409" } });
    expect(fixtureRow(await other.client.rpc("enroll_in_course", updatedArgs), enrollmentSchema).course_version_id).toBe(revised.id);
    expect(await other.client.from("lessons").select("id").eq("course_version_id", course.id)).toMatchObject({ error: null, data: [] });

    expect(await late.client.rpc("set_course_bookmark", { ...bookmarkArgs, p_saved: true }))
      .toMatchObject({ error: null, data: true });
    await setCourseAvailability(courseId, "archived");
    expect(await listStudentCourses()).not.toContainEqual(expect.objectContaining({ id: courseId }));
    expect(await listStudentEnrollments()).toContainEqual(expect.objectContaining({ id: courseId, availability: "archived", completed: false }));
    expect(await readStudentStudy(courseId)).toMatchObject({ course: { version_id: course.id } });
    expect((await late.client.rpc("enroll_in_course", updatedArgs)).error?.code).toBe("42501");
    expect((await late.client.rpc("set_course_bookmark", { ...bookmarkArgs, p_saved: true })).error?.code).toBe("42501");
    expect((await student.client.rpc("confirm_lesson", confirmArgs)).error).toBeNull();

    const prerequisiteEnrollment = fixtureRow(await student.client.rpc("enroll_in_course", {
      p_course_id: prerequisite.course_id, p_expected_version_id: prerequisite.id,
    }), enrollmentSchema);
    for (const lesson of prerequisite.lessons.filter(({ required_for_completion }) => required_for_completion)) {
      expect((await student.client.rpc("confirm_lesson", { p_enrollment_id: prerequisiteEnrollment.id, p_lesson_id: lesson.id })).error)
        .toBeNull();
    }
    expect(await readStudentCourse(courseId)).toMatchObject({ prerequisites: [{ ...prerequisiteStatus, completed: true }] });
    expect(await listStudentEnrollments()).toContainEqual(expect.objectContaining({ id: courseId, completed: true }));

    await setCourseAvailability(courseId, "unpublished");
    expect(await listStudentCourses()).not.toContainEqual(expect.objectContaining({ id: courseId }));
    expect(await readStudentCourse(courseId)).toMatchObject({ version_id: course.id, availability: "unpublished" });
    expect(await readStudentStudy(courseId)).toBeNull();
    expect((await student.client.rpc("confirm_lesson", confirmArgs)).error?.code).toBe("42501");
    expect((await student.client.rpc("start_assessment_attempt", {
      p_version_id: course.assessmentId, p_enrollment_id: enrollment.id,
    })).error?.code).toBe("42501");
    expect(await readStudentAttempt(attempt.id)).toMatchObject({ attempt: { passed: true } });
    expect(await listStudentBadges()).toContainEqual(expect.objectContaining({ course_id: courseId, course_version_id: course.id }));
    expect(await listStudentSavedCourses()).toEqual([]);

    vi.mocked(createClient).mockResolvedValue(late.client);
    expect(await listStudentEnrollments()).toEqual([]);
    expect(await readStudentCourse(courseId)).toBeNull();
    expect(await listStudentSavedCourses()).toEqual([{ id: courseId, unavailable: true }]);
    expect(await late.client.rpc("set_course_bookmark", { ...bookmarkArgs, p_saved: false }))
      .toMatchObject({ error: null, data: false });
    expect(await listStudentSavedCourses()).toEqual([]);

    const { origin, publishableKey } = assertHostedTestConfiguration();
    const departing = createApiClient<Database>(origin, publishableKey, { auth: { persistSession: false } });
    const { data, error } = await departing.auth.signInWithPassword({ email: student.email, password });
    if (error) throw new Error("Could not prepare the revoked learner session.");
    const revoked = createApiClient<Database>(origin, publishableKey, {
      auth: { persistSession: false },
      global: { headers: { Authorization: `Bearer ${data.session.access_token}` } },
    });
    expect((await departing.auth.signOut({ scope: "local" })).error).toBeNull();
    vi.mocked(createClient).mockResolvedValue(revoked);
    expect(await listStudentEnrollments()).toEqual([]);
    expect(await readStudentAttempt(attempt.id)).toBeNull();
    expect((await revoked.rpc("set_course_bookmark", { ...bookmarkArgs, p_saved: false })).error?.code).toBe("42501");
  });
}, 180_000);
