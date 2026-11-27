import { createClient as createApiClient } from "@supabase/supabase-js";
import { expect, test, vi } from "vitest";
import { z } from "zod";
import { readProfessorCourseProgress } from "@/src/features/learning/progress/queries/get-professor-course-progress.server";
import { listStudentBadges } from "@/src/features/learning/progress/queries/list-student-badges.server";
import { listStudentEnrollments } from "@/src/features/learning/enrollment/queries/list-student-enrollments.server";
import { readStudentCourseProgress } from "@/src/features/learning/progress/queries/get-student-course-progress.server";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { createClient } from "@/src/infrastructure/supabase/server";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { assertHostedTestConfiguration } from "../support/hosted-project";
import { fixtureRow, publishStudentCourse, reviseStudentCourse } from "../support/student-learning-fixtures";

vi.mock("server-only", () => ({}));
vi.mock("@/src/infrastructure/supabase/server", () => ({ createClient: vi.fn(), hasAuthSessionCookie: async () => false }));

const idSchema = z.object({ id: z.uuid() });
const resultSchema = idSchema.extend({ passed: z.boolean(), submitted_at: z.string() });
const completionSchema = idSchema.extend({ course_version_id: z.uuid(), completed_at: z.string() });

test("FR-ROLE-02 / FR-LEARN-04/05 verify pinned evidence once under concurrent signals and scope the roster", async () => {
  await withCourseAuthoringFixtures(async ({ runId, owner, createAccount, setCourseAvailability }) => {
    const student = await createAccount("completion-student", "student");
    const newStudent = await createAccount("completion-new-student", "student");
    const unrelated = await createAccount("completion-other-professor", "professor");
    const prerequisite = await publishStudentCourse(owner.client, `${runId}-Prerequisite`);
    const course = await publishStudentCourse(owner.client, `${runId}-Applied learning`, [prerequisite.course_id], {
      required: true,
      policy: { version: 1, passing_percentage: 100, attempt_limit: 3, feedback: "immediate" },
    });
    const affected = await publishStudentCourse(owner.client, `${runId}-Paused dependent`, [prerequisite.course_id]);
    const client = student.client;
    const applied = fixtureRow(await client.rpc("enroll_in_course", {
      p_course_id: course.course_id, p_expected_version_id: course.id,
    }), idSchema);
    const foundation = fixtureRow(await client.rpc("enroll_in_course", {
      p_course_id: prerequisite.course_id, p_expected_version_id: prerequisite.id,
    }), idSchema);
    const affectedEnrollment = fixtureRow(await client.rpc("enroll_in_course", {
      p_course_id: affected.course_id, p_expected_version_id: affected.id,
    }), idSchema);
    const newEnrollment = fixtureRow(await newStudent.client.rpc("enroll_in_course", {
      p_course_id: course.course_id, p_expected_version_id: course.id,
    }), idSchema);
    const verifyArgs = { p_enrollment_id: applied.id };
    const confirm = (enrollmentId: string, lessonId: string) => client.rpc("confirm_lesson", {
      p_enrollment_id: enrollmentId, p_lesson_id: lessonId,
    });
    const finalize = (attemptId: string) => client.rpc("finalize_assessment_attempt", {
      p_attempt_id: attemptId, p_expected_answer_revision: 1,
    });

    async function prepareAttempt(selectedOptionId: string): Promise<string> {
      const attempt = fixtureRow(await client.rpc("start_assessment_attempt", {
        p_version_id: course.assessmentId, p_enrollment_id: applied.id,
      }), idSchema.extend({ answer_revision: z.literal(0) }));
      expect((await client.rpc("save_attempt_answer", {
        p_attempt_id: attempt.id, p_expected_answer_revision: attempt.answer_revision,
        p_question_id: course.questionId, p_selected_option_id: selectedOptionId,
      })).error).toBeNull();
      return attempt.id;
    }

    vi.mocked(createClient).mockResolvedValue(client);
    expect(await listStudentEnrollments()).toContainEqual(expect.objectContaining({
      id: course.course_id, started: false, completed: false,
    }));
    expect(await readStudentCourseProgress(course.course_id)).toMatchObject({ started: false, badge: null });

    const failedOption = course.questions[0].options[1].id;
    const passingAttemptId = await prepareAttempt(course.correctOptionId);
    expect(await listStudentEnrollments()).toContainEqual(expect.objectContaining({
      id: course.course_id, started: true, completed: false,
    }));
    expect(await readStudentCourseProgress(course.course_id)).toMatchObject({ started: true, badge: null, results: [] });

    const pass = fixtureRow(await finalize(passingAttemptId), resultSchema);
    const fail = fixtureRow(await finalize(await prepareAttempt(failedOption)), resultSchema);
    expect(pass.passed).toBe(true);
    expect(fail.passed).toBe(false);
    expect((await confirm(applied.id, course.lessons[0].id)).error).toBeNull();
    expect((await confirm(foundation.id, prerequisite.lessons[0].id)).error).toBeNull();
    for (const lesson of affected.lessons.filter(({ required_for_completion }) => required_for_completion)) {
      expect((await confirm(affectedEnrollment.id, lesson.id)).error).toBeNull();
    }
    await setCourseAvailability(affected.course_id, "unpublished");
    expect((await client.rpc("verify_course_completion", verifyArgs)).error).toBeNull();
    expect(await client.from("course_completions").select("id").eq("enrollment_id", applied.id))
      .toMatchObject({ error: null, data: [] });

    expect(await readStudentCourseProgress(course.course_id)).toMatchObject({
      course: { version_id: course.id },
      assessments: [{ id: course.assessmentId, passed: true }],
      prerequisites: [{ course_id: prerequisite.course_id, completed: false }],
      badge: null,
      canRecheckCompletion: false,
      results: expect.arrayContaining([
        expect.objectContaining({ id: fail.id, passed: false }),
        expect.objectContaining({ id: pass.id, passed: true }),
      ]),
    });

    const finalAttemptId = await prepareAttempt(failedOption);
    const signals = await Promise.all([
      finalize(finalAttemptId),
      confirm(applied.id, course.lessons[1].id),
      confirm(foundation.id, prerequisite.lessons[1].id),
    ]);
    for (const signal of signals) expect(signal.error).toBeNull();
    const automatic = await client.from("course_completions").select("id, course_version_id, completed_at")
      .eq("enrollment_id", applied.id).single();
    const completion = fixtureRow(automatic, completionSchema);
    expect(completion.course_version_id).toBe(course.id);
    expect(await readStudentCourseProgress(course.course_id)).toMatchObject({ badge: { completion_id: completion.id } });
    expect(fixtureRow(await finalize(finalAttemptId), resultSchema).passed).toBe(false);

    const repeated = await Promise.all([
      client.rpc("verify_course_completion", verifyArgs), client.rpc("verify_course_completion", verifyArgs),
    ]);
    expect(repeated.map((response) => fixtureRow(response, completionSchema))).toEqual([completion, completion]);
    expect(await client.from("course_completions").select("id, course_version_id, completed_at").eq("enrollment_id", applied.id))
      .toMatchObject({ error: null, data: [completion] });
    expect(await client.from("completion_assessment_evidence").select("attempt_id, assessment_version_id")
      .eq("completion_id", completion.id)).toMatchObject({ error: null, data: [{
        attempt_id: pass.id, assessment_version_id: course.assessmentId,
      }] });

    const revised = await reviseStudentCourse(owner.client, prerequisite, `${prerequisite.title} revised`);
    expect(await readStudentCourseProgress(affected.course_id)).toMatchObject({
      course: { availability: "unpublished" }, badge: null, canRecheckCompletion: false,
    });
    await setCourseAvailability(affected.course_id, "archived");
    expect(await readStudentCourseProgress(affected.course_id)).toMatchObject({
      course: { availability: "archived" },
      prerequisites: [{ course_id: prerequisite.course_id, title: prerequisite.title, completed: true }],
      badge: null,
      canRecheckCompletion: true,
    });
    const recovered = fixtureRow(await client.rpc("verify_course_completion", {
      p_enrollment_id: affectedEnrollment.id,
    }), completionSchema);
    expect(await readStudentCourseProgress(affected.course_id)).toMatchObject({
      badge: { completion_id: recovered.id, course_id: affected.course_id }, canRecheckCompletion: false,
    });
    expect(await listStudentBadges()).toEqual(expect.arrayContaining([
      expect.objectContaining({ course_id: prerequisite.course_id, course_version_id: prerequisite.id }),
      expect.objectContaining({ completion_id: completion.id, course_id: course.course_id, title: course.title }),
    ]));
    expect((await listStudentBadges()).filter(({ course_id }) => course_id === course.course_id)).toHaveLength(1);
    expect((await listStudentBadges()).some(({ course_version_id }) => course_version_id === revised.id)).toBe(false);

    const revisedCourse = await reviseStudentCourse(owner.client, course, `${course.title} revised`);
    await setCourseAvailability(course.course_id, "unpublished");
    expect(await readStudentCourseProgress(course.course_id)).toMatchObject({
      course: { availability: "unpublished", version_id: course.id },
      lessons: [],
      assessments: [],
      canRecheckCompletion: false,
      results: expect.arrayContaining([expect.objectContaining({ id: pass.id, passed: true })]),
      badge: { completion_id: completion.id },
    });

    const rosterArgs = { p_course_id: course.course_id };
    vi.mocked(createClient).mockResolvedValue(owner.client);
    expect(await readProfessorCourseProgress(course.course_id)).toEqual({
      course: { id: course.course_id, version_id: revisedCourse.id, title: revisedCourse.title },
      counts: { enrolled: 2, inProgress: 0, completed: 1 },
      roster: expect.arrayContaining([
        {
          enrollment_id: applied.id, full_name: "Course authoring fixture completion-student",
          version_number: 1, status: "completed", confirmed_lessons: 2, required_lessons: 2,
          passed_assessments: 1, required_assessments: 1,
        },
        {
          enrollment_id: newEnrollment.id, full_name: "Course authoring fixture completion-new-student",
          version_number: 1, status: "enrolled", confirmed_lessons: 0, required_lessons: 2,
          passed_assessments: 0, required_assessments: 1,
        },
      ]),
    });
    const roster = await owner.client.rpc("professor_course_roster", rosterArgs).order("full_name").order("enrollment_id");
    expect(roster).toMatchObject({ error: null, data: expect.any(Array) });
    expect(roster.data?.map((row) => Object.keys(row).sort())).toEqual(Array.from({ length: 2 }, () => [
      "confirmed_lessons", "enrollment_id", "full_name", "passed_assessments", "required_assessments",
      "required_lessons", "status", "version_number",
    ]));
    expect(roster.data?.map(({ enrollment_id }) => enrollment_id)).not.toContain(affectedEnrollment.id);
    const snapshot = await owner.client.rpc("professor_course_roster_snapshot", rosterArgs);
    expect(snapshot.error).toBeNull();
    expect(snapshot.data).toEqual(roster.data);
    expect(await owner.client.from("assessment_attempts").select("id, purpose").eq("student_id", student.id))
      .toMatchObject({ error: null, data: [] });

    vi.mocked(createClient).mockResolvedValue(unrelated.client);
    expect(await readProfessorCourseProgress(course.course_id)).toBeNull();
    expect(await unrelated.client.rpc("professor_course_roster", rosterArgs)).toMatchObject({ error: null, data: [] });
    expect(await client.rpc("professor_course_roster", rosterArgs)).toMatchObject({ error: null, data: [] });
    expect(await unrelated.client.rpc("professor_course_roster_snapshot", rosterArgs)).toMatchObject({ error: null, data: [] });
    expect(await client.rpc("professor_course_roster_snapshot", rosterArgs)).toMatchObject({ error: null, data: [] });
    expect((await newStudent.client.rpc("verify_course_completion", verifyArgs)).error?.code).toBe("42501");

    const { data: ownerSession, error: sessionError } = await owner.client.auth.getSession();
    if (sessionError || !ownerSession.session) throw new Error("Could not read the fixture professor session.");
    const { origin, publishableKey } = assertHostedTestConfiguration();
    const anonymous = createApiClient<Database>(origin, publishableKey, { auth: { persistSession: false } });
    expect((await anonymous.rpc("professor_course_roster_snapshot", rosterArgs)).error?.code).toBe("42501");
    const revokedOwner = createApiClient<Database>(origin, publishableKey, {
      auth: { persistSession: false },
      global: { headers: { Authorization: `Bearer ${ownerSession.session.access_token}` } },
    });
    expect((await owner.client.auth.signOut({ scope: "local" })).error).toBeNull();
    expect(await revokedOwner.rpc("professor_course_roster", rosterArgs)).toMatchObject({ error: null, data: [] });
    expect(await revokedOwner.rpc("professor_course_roster_snapshot", rosterArgs)).toMatchObject({ error: null, data: [] });
  });
}, 240_000);
