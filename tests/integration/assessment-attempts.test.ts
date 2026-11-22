import { expect, test, vi } from "vitest";
import { z } from "zod";
import { listStudentCourseAttemptResults, readStudentAttempt, readStudentStudy } from "@/src/lib/learning/student";
import { createClient } from "@/src/lib/supabase/server";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { fixtureRow, publishStudentCourse } from "../support/student-learning-fixtures";

vi.mock("server-only", () => ({}));
vi.mock("@/src/lib/supabase/server", () => ({ createClient: vi.fn(), hasAuthSessionCookie: async () => false }));

const identity = z.object({ id: z.uuid() });
const attemptRow = identity.extend({
  attempt_number: z.number().int(),
  submitted_at: z.string().nullable(),
  correct_count: z.number().nullable(),
  question_count: z.number().nullable(),
  passed: z.boolean().nullable(),
});

test("FR-ASSESS-01/04 grades pinned attempts exactly and preserves prior passes under retries and moderation", async () => {
  await withCourseAuthoringFixtures(async ({ runId, owner, createAccount, createTopic, setCourseAvailability }) => {
    const student = await createAccount("assessment-student", "student");
    const other = await createAccount("assessment-other", "student");
    const topicId = await createTopic();
    const course = await publishStudentCourse(owner.client, `${runId}-Assessment fixture`, [], {
      required: true,
      questionCount: 3,
      topicId,
      policy: { version: 1, passing_percentage: 66.67, attempt_limit: 3, feedback: "after_attempt_limit" },
    });
    vi.mocked(createClient).mockResolvedValue(student.client);
    const enrollment = fixtureRow(await student.client.rpc("enroll_in_course", {
      p_course_id: course.course_id, p_expected_version_id: course.id,
    }), identity);
    const startArgs = { p_version_id: course.assessmentId, p_enrollment_id: enrollment.id };
    const [firstQuestion, secondQuestion, thirdQuestion] = course.questions;
    const start = async () => fixtureRow(await student.client.rpc("start_assessment_attempt", startArgs), attemptRow);
    const finalize = (attemptId: string) => student.client.rpc("finalize_assessment_attempt", { p_attempt_id: attemptId });
    const feedback = (attemptId: string) => student.client.rpc("assessment_feedback", { p_attempt_id: attemptId }, { count: "exact" });
    async function answer(attemptId: string, correctCount: number): Promise<void> {
      for (const [index, question] of course.questions.entries()) {
        expect(await student.client.rpc("save_attempt_answer", {
          p_attempt_id: attemptId, p_question_id: question.id, p_selected_option_id: question.options[index < correctCount ? 0 : 1].id,
        })).toMatchObject({ error: null, data: attemptId });
      }
    }

    expect((await owner.client.rpc("start_assessment_attempt", startArgs)).error?.code).toBe("42501");
    expect((await other.client.rpc("start_assessment_attempt", startArgs)).error?.code).toBe("42501");
    expect((await student.client.rpc("start_assessment_attempt", { p_version_id: course.assessmentId })).error?.code).toBe("42501");
    expect(await readStudentStudy(course.course_id)).toMatchObject({ assessments: [{
      id: course.assessmentId, question_count: 3, remaining_attempts: 3,
      policy: { passing_percentage: 66.67, feedback: "after_attempt_limit" },
    }] });
    const first = await start();
    const cursorArgs = {
      p_attempt_id: first.id, p_question_id: firstQuestion.id, p_selected_option_id: firstQuestion.correct_option_id,
      p_destination_question_id: secondQuestion.id,
    };
    expect((await other.client.rpc("navigate_assessment_attempt", cursorArgs)).error?.code).toBe("42501");
    expect((await student.client.rpc("navigate_assessment_attempt", {
      ...cursorArgs, p_destination_question_id: course.id,
    })).error?.code).toBe("23514");
    expect((await student.client.rpc("navigate_assessment_attempt", {
      ...cursorArgs, p_selected_option_id: thirdQuestion.correct_option_id,
    })).error?.code).toBe("23514");
    expect(await readStudentAttempt(first.id)).toMatchObject({
      position: null, questions: [expect.objectContaining({ selected_option_id: null }), expect.anything(), expect.anything()],
      feedback: [],
    });
    expect(await student.client.rpc("navigate_assessment_attempt", cursorArgs)).toMatchObject({ error: null, data: first.id });
    expect(await student.client.rpc("navigate_assessment_attempt", cursorArgs)).toMatchObject({ error: null, data: first.id });
    expect(await readStudentAttempt(first.id)).toMatchObject({ position: secondQuestion.id, can_continue: true, feedback: [] });
    expect((await finalize(first.id)).error?.code).toBe("23514");
    expect((await student.client.rpc("assessment_author_keys", { p_version_id: course.assessmentId })).error?.code).toBe("42501");
    expect((await other.client.rpc("assessment_feedback", { p_attempt_id: first.id })).error?.code).toBe("42501");
    expect(await feedback(first.id)).toMatchObject({ error: null, data: [], count: 0 });

    for (const lesson of course.lessons.filter((lesson) => lesson.required_for_completion)) {
      expect((await student.client.rpc("confirm_lesson", { p_enrollment_id: enrollment.id, p_lesson_id: lesson.id })).error).toBeNull();
    }
    await answer(first.id, 2);
    expect(fixtureRow(await finalize(first.id), attemptRow)).toMatchObject({ correct_count: 2, question_count: 3, passed: false });
    expect(await readStudentAttempt(first.id)).toMatchObject({ can_retry: true, remaining_attempts: 2, feedback: [] });
    expect(await student.client.from("course_completions").select("id")).toMatchObject({ error: null, data: [] });
    expect(await student.client.from("attempt_topic_results").select("topic_id").eq("attempt_id", first.id))
      .toMatchObject({ error: null, data: [] });

    const second = await start();
    await answer(second.id, 3);
    expect(fixtureRow(await finalize(second.id), attemptRow)).toMatchObject({ correct_count: 3, question_count: 3, passed: true });
    const completion = fixtureRow(await student.client.from("course_completions").select("id").single(), identity);
    expect(await readStudentAttempt(second.id)).toMatchObject({ can_retry: false, remaining_attempts: 1, feedback: [] });

    const [third, duplicateStart] = await Promise.all([start(), start()]);
    expect(duplicateStart).toEqual(third);
    expect(third.attempt_number).toBe(3);
    expect(await readStudentAttempt(first.id)).toMatchObject({ can_retry: false, remaining_attempts: 0, feedback: [] });
    await setCourseAvailability(course.course_id, "unpublished");
    expect(await readStudentAttempt(third.id)).toBeNull();
    expect((await student.client.rpc("navigate_assessment_attempt", { p_attempt_id: third.id })).error?.code).toBe("42501");
    expect(await readStudentAttempt(first.id)).toMatchObject({ can_retry: false, remaining_attempts: "unavailable", feedback: [] });
    expect((await listStudentCourseAttemptResults(course.course_id)).map(({ id }) => id)).toEqual([second.id, first.id]);
    await setCourseAvailability(course.course_id, "archived");

    await answer(third.id, 0);
    const [repeatOne, edit, repeatTwo] = await Promise.all([
      finalize(third.id), student.client.rpc("navigate_assessment_attempt", { ...cursorArgs, p_attempt_id: third.id }),
      finalize(third.id),
    ]);
    const final = fixtureRow(repeatOne, attemptRow);
    expect(fixtureRow(repeatTwo, attemptRow)).toEqual(final);
    expect(final).toMatchObject({ correct_count: edit.error ? 0 : 1, question_count: 3, passed: false });
    if (edit.error) expect(edit.error.code).toBe("55000");
    expect((await student.client.rpc("navigate_assessment_attempt", { p_attempt_id: third.id })).error?.code).toBe("55000");
    const extraStarts = await Promise.all([
      student.client.rpc("start_assessment_attempt", startArgs), student.client.rpc("start_assessment_attempt", startArgs),
    ]);
    expect(extraStarts.map(({ error }) => error?.code)).toEqual(["55000", "55000"]);
    expect(await student.client.from("completion_assessment_evidence").select("attempt_id").eq("completion_id", completion.id))
      .toMatchObject({ error: null, data: [{ attempt_id: second.id }] });

    const firstPage = await feedback(first.id).range(0, 0);
    const lastPage = await feedback(first.id).range(1, 2);
    expect(firstPage).toMatchObject({ error: null, count: 3, data: [{ question_id: firstQuestion.id }] });
    expect(lastPage).toMatchObject({ error: null, count: 3, data: [
      { question_id: secondQuestion.id }, { question_id: thirdQuestion.id },
    ] });
    expect(await student.client.from("attempt_topic_results").select("topic_id, correct_count, question_count").eq("attempt_id", first.id))
      .toMatchObject({ error: null, data: [{ topic_id: topicId, correct_count: 2, question_count: 3 }] });
    await setCourseAvailability(course.course_id, "unpublished");
    expect(await readStudentAttempt(first.id)).toMatchObject({
      can_retry: false, remaining_attempts: "unavailable", feedback: course.questions.map((question) => expect.objectContaining({
        question_id: question.id, explanation: question.explanation,
      })),
    });
    vi.mocked(createClient).mockResolvedValue(other.client);
    expect(await readStudentAttempt(first.id)).toBeNull();
    expect(await listStudentCourseAttemptResults(course.course_id)).toEqual([]);
  });
}, 180_000);
