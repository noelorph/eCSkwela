import { createClient as createApiClient } from "@supabase/supabase-js";
import { expect, test, vi } from "vitest";
import { z } from "zod";
import { listStudentCourseAttemptResults } from "@/src/features/assessments/queries/get-attempt-results.server";
import { readStudentAttempt } from "@/src/features/assessments/queries/get-student-attempt.server";
import { readStudentStudy } from "@/src/features/learning/study/queries/read-student-study.server";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { createClient } from "@/src/infrastructure/supabase/server";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { assertHostedTestConfiguration } from "../support/hosted-project";
import { fixtureRow, publishStudentCourse } from "../support/student-learning-fixtures";

vi.mock("server-only", () => ({}));
vi.mock("@/src/infrastructure/supabase/server", () => ({ createClient: vi.fn(), hasAuthSessionCookie: async () => false }));

const identity = z.object({ id: z.uuid() });
const attemptRow = identity.extend({
  answer_revision: z.number().int().nonnegative(),
  attempt_number: z.number().int(),
  submitted_at: z.string().nullable(),
  correct_count: z.number().nullable(),
  question_count: z.number().nullable(),
  passed: z.boolean().nullable(),
});

test("FR-ASSESS-01/04 rejects stale answer edits and grades the reviewed revision exactly under retries and moderation", async () => {
  await withCourseAuthoringFixtures(async ({ runId, password, owner, createAccount, createTopic, setCourseAvailability }) => {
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
    const finalize = (attemptId: string, answerRevision: number) => student.client.rpc("finalize_assessment_attempt", {
      p_attempt_id: attemptId, p_expected_answer_revision: answerRevision,
    });
    const feedback = (attemptId: string) => student.client.rpc("assessment_feedback", { p_attempt_id: attemptId }, { count: "exact" });
    const staleAnswers = { status: 409, data: null, error: { code: "PT409" } };
    async function answerRemaining(attemptId: string, correctCount: number, answeredCount = 0): Promise<number> {
      let answerRevision = answeredCount;
      for (const question of course.questions.slice(answeredCount)) {
        expect(await student.client.rpc("save_attempt_answer", {
          p_attempt_id: attemptId, p_expected_answer_revision: answerRevision,
          p_question_id: question.id, p_selected_option_id: question.options[answerRevision < correctCount ? 0 : 1].id,
        })).toMatchObject({ error: null, data: attemptId });
        answerRevision++;
      }
      return answerRevision;
    }

    expect((await owner.client.rpc("start_assessment_attempt", startArgs)).error?.code).toBe("42501");
    expect((await other.client.rpc("start_assessment_attempt", startArgs)).error?.code).toBe("42501");
    expect((await student.client.rpc("start_assessment_attempt", { p_version_id: course.assessmentId })).error?.code).toBe("42501");
    expect(await readStudentStudy(course.course_id)).toMatchObject({ assessments: [{
      id: course.assessmentId, question_count: 3, remaining_attempts: 3,
      policy: { passing_percentage: "66.67", feedback: "after_attempt_limit" },
    }] });
    const first = await start();
    expect(first.answer_revision).toBe(0);
    const cursorArgs = {
      p_expected_answer_revision: first.answer_revision,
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
    expect(await student.client.rpc("navigate_assessment_attempt", cursorArgs)).toMatchObject(staleAnswers);
    expect(await student.client.rpc("navigate_assessment_attempt", { ...cursorArgs, p_expected_answer_revision: 1 }))
      .toMatchObject({ error: null, data: first.id });
    expect(await readStudentAttempt(first.id)).toMatchObject({
      answer_revision: 1, position: secondQuestion.id, can_continue: true, feedback: [],
    });
    expect((await finalize(first.id, 1)).error?.code).toBe("23514");
    expect((await student.client.rpc("assessment_author_keys", { p_version_id: course.assessmentId })).error?.code).toBe("42501");
    expect((await other.client.rpc("assessment_feedback", { p_attempt_id: first.id })).error?.code).toBe("42501");
    expect(await feedback(first.id)).toMatchObject({ error: null, data: [], count: 0 });

    for (const lesson of course.lessons.filter((lesson) => lesson.required_for_completion)) {
      expect((await student.client.rpc("confirm_lesson", { p_enrollment_id: enrollment.id, p_lesson_id: lesson.id })).error).toBeNull();
    }
    const reviewedRevision = await answerRemaining(first.id, 1, 1);
    expect(await readStudentAttempt(first.id)).toMatchObject({
      answer_revision: reviewedRevision,
      questions: [expect.anything(), expect.objectContaining({ selected_option_id: secondQuestion.options[1].id }), expect.anything()],
    });
    const { origin, publishableKey } = assertHostedTestConfiguration();
    const otherTab = createApiClient<Database>(origin, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    expect(await otherTab.auth.signInWithPassword({ email: student.email, password }))
      .toMatchObject({ error: null, data: { user: { id: student.id } } });
    const staleEdit = {
      p_attempt_id: first.id, p_expected_answer_revision: reviewedRevision,
      p_question_id: secondQuestion.id, p_selected_option_id: secondQuestion.options[1].id,
    };
    expect(await otherTab.rpc("save_attempt_answer", { ...staleEdit, p_selected_option_id: secondQuestion.correct_option_id }))
      .toMatchObject({ error: null, data: first.id });
    expect(await student.client.rpc("save_attempt_answer", staleEdit)).toMatchObject(staleAnswers);
    expect(await student.client.rpc("navigate_assessment_attempt", {
      ...staleEdit, p_destination_question_id: thirdQuestion.id,
    })).toMatchObject(staleAnswers);
    expect(await finalize(first.id, reviewedRevision)).toMatchObject(staleAnswers);
    const latestRevision = reviewedRevision + 1;
    expect(await student.client.from("assessment_attempts").select("answer_revision, submitted_at, correct_count")
      .eq("id", first.id).single()).toMatchObject({
      error: null, data: { answer_revision: latestRevision, submitted_at: null, correct_count: null },
    });
    expect(await readStudentAttempt(first.id)).toMatchObject({
      answer_revision: latestRevision, position: secondQuestion.id,
      questions: [expect.anything(), expect.objectContaining({ selected_option_id: secondQuestion.correct_option_id }), expect.anything()],
    });
    expect(fixtureRow(await finalize(first.id, latestRevision), attemptRow))
      .toMatchObject({ correct_count: 2, question_count: 3, passed: false });
    expect(await readStudentAttempt(first.id)).toMatchObject({ can_retry: true, remaining_attempts: 2, feedback: [] });
    expect(await student.client.from("course_completions").select("id")).toMatchObject({ error: null, data: [] });
    expect(await student.client.from("attempt_topic_results").select("topic_id").eq("attempt_id", first.id))
      .toMatchObject({ error: null, data: [] });

    const second = await start();
    const passedRevision = await answerRemaining(second.id, 3);
    expect(fixtureRow(await finalize(second.id, passedRevision), attemptRow))
      .toMatchObject({ correct_count: 3, question_count: 3, passed: true });
    const completion = fixtureRow(await student.client.from("course_completions").select("id").single(), identity);
    expect(await readStudentAttempt(second.id)).toMatchObject({ can_retry: false, remaining_attempts: 1, feedback: [] });

    const [third, duplicateStart] = await Promise.all([start(), start()]);
    expect(duplicateStart).toEqual(third);
    expect(third.attempt_number).toBe(3);
    expect(await readStudentAttempt(first.id)).toMatchObject({ can_retry: false, remaining_attempts: 0, feedback: [] });
    await setCourseAvailability(course.course_id, "unpublished");
    expect(await readStudentAttempt(third.id)).toBeNull();
    expect((await student.client.rpc("navigate_assessment_attempt", {
      p_attempt_id: third.id, p_expected_answer_revision: third.answer_revision,
    })).error?.code).toBe("42501");
    expect(await readStudentAttempt(first.id)).toMatchObject({ can_retry: false, remaining_attempts: "unavailable", feedback: [] });
    expect((await listStudentCourseAttemptResults(course.course_id)).map(({ id }) => id)).toEqual([second.id, first.id]);
    await setCourseAvailability(course.course_id, "archived");

    const racedRevision = await answerRemaining(third.id, 0);
    const [repeatOne, edit, repeatTwo] = await Promise.all([
      finalize(third.id, racedRevision),
      student.client.rpc("navigate_assessment_attempt", {
        ...cursorArgs, p_attempt_id: third.id, p_expected_answer_revision: racedRevision,
      }),
      finalize(third.id, racedRevision),
    ]);
    let final: z.infer<typeof attemptRow>;
    if (edit.error) {
      expect(edit.error.code).toBe("55000");
      final = fixtureRow(repeatOne, attemptRow);
      expect(fixtureRow(repeatTwo, attemptRow)).toEqual(final);
      expect(final).toMatchObject({ answer_revision: racedRevision, correct_count: 0 });
    } else {
      expect(edit.data).toBe(third.id);
      expect(repeatOne).toMatchObject(staleAnswers);
      expect(repeatTwo).toMatchObject(staleAnswers);
      final = fixtureRow(await finalize(third.id, racedRevision + 1), attemptRow);
      expect(final).toMatchObject({ answer_revision: racedRevision + 1, correct_count: 1 });
    }
    expect(final).toMatchObject({ question_count: 3, passed: false, submitted_at: expect.any(String) });
    expect(fixtureRow(await finalize(third.id, final.answer_revision), attemptRow)).toEqual(final);
    expect((await student.client.rpc("navigate_assessment_attempt", {
      p_attempt_id: third.id, p_expected_answer_revision: final.answer_revision,
    })).error?.code).toBe("55000");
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
