import "server-only";

import { z } from "zod";
import { readAllCourseData, readCourseData } from "@/src/features/courses/shared/queries/course-reads.server";
import { readCourseAccess } from "@/src/features/accounts/access/queries/read-course-access.server";
import { readAssessmentPolicy, readDiagnosticPolicy } from "../schemas/assessment-policy.schema";
import { readQuestions } from "./get-assessment-questions.server";
import { resultFields, attemptResult, remainingAttempts } from "./get-attempt-results.server";

export async function readStudentAttempt(attemptId: string) {
  const access = await readCourseAccess("student");
  if (!access || !z.uuid().safeParse(attemptId).success) return null;
  const { client, userId } = access;

  const attemptResponse = await client.from("assessment_attempts")
    .select(`${resultFields}, purpose, assessment_version_id, resume_position, enrollment_id, answer_revision`)
    .eq("id", attemptId).eq("student_id", userId).maybeSingle();
  const attempt = readCourseData(attemptResponse);
  if (!attempt || (attempt.purpose !== "course" && attempt.purpose !== "diagnostic")) return null;

  const [assessmentResponse, enrollmentResponse] = await Promise.all([
    client.from("assessment_versions").select("id, title, policy, passing_percentage_text:policy->>passing_percentage")
      .eq("id", attempt.assessment_version_id).maybeSingle(),
    attempt.enrollment_id ? client.from("enrollments")
      .select("course_id, course:courses!enrollments_course_id_fkey(availability)")
      .eq("id", attempt.enrollment_id).eq("student_id", userId).maybeSingle() : null,
  ]);
  const assessment = readCourseData(assessmentResponse);
  const enrollment = enrollmentResponse && readCourseData(enrollmentResponse);
  if (!assessment || (attempt.purpose === "course" && !enrollment?.course)) return null;
  const diagnostic = attempt.purpose === "diagnostic";
  const coursePolicy = diagnostic ? null : readAssessmentPolicy(assessment.policy, assessment.passing_percentage_text);
  const policy = diagnostic ? readDiagnosticPolicy(assessment.policy) : coursePolicy;
  const canStudyCourse = enrollment?.course?.availability === "published" || enrollment?.course?.availability === "archived";
  const latestResponse = canStudyCourse && coursePolicy ? await client.from("assessment_attempts")
    .select("attempt_number")
    .eq("assessment_version_id", attempt.assessment_version_id).eq("student_id", userId)
    .order("attempt_number", { ascending: false }).limit(1).maybeSingle() : null;
  const latest = latestResponse && readCourseData(latestResponse);
  const remaining = remainingAttempts(coursePolicy?.attempt_limit, latest?.attempt_number ?? attempt.attempt_number);
  const base = {
    attempt: attemptResult(attempt),
    answer_revision: attempt.answer_revision,
    assessment: { id: assessment.id, title: assessment.title, policy },
    purpose: attempt.purpose,
    course_id: enrollment?.course_id ?? null,
    remaining_attempts: diagnostic || (canStudyCourse && coursePolicy) ? remaining : "unavailable" as const,
    can_retry: Boolean(canStudyCourse && coursePolicy && attempt.passed === false && remaining !== 0),
  };

  if (attempt.submitted_at) {
    const [allowedFeedback, topicRows] = await Promise.all([
      // The protected RPC yields rows in the order of the pinned assessment questions.
      readAllCourseData((first, last) => client.rpc("assessment_feedback", { p_attempt_id: attemptId }, { count: "exact" })
        .range(first, last)),
      diagnostic ? readAllCourseData((first, last) => client.from("attempt_topic_results")
        .select("topic_id, correct_count, question_count, topic:topics(name)", { count: "exact" })
        .eq("attempt_id", attemptId).order("topic_id").range(first, last)) : [],
    ]);
    const feedback = allowedFeedback.map(({
      question_id, prompt, correct_option_text, selected_option_text, explanation,
    }) => ({ question_id, prompt, correct_option_text, selected_option_text, explanation }));
    const topics = topicRows.flatMap(({ topic, ...result }) => topic ? [{ name: topic.name, ...result }] : [])
      .sort((left, right) => left.name.localeCompare(right.name));
    return { ...base, questions: [], feedback, topics, position: null, can_continue: false };
  }

  if (!diagnostic && !canStudyCourse) {
    return { ...base, questions: [], feedback: [], topics: [], position: null, can_continue: false };
  }

  const [questions, savedAnswers] = await Promise.all([
    readQuestions(client, assessment.id),
    readAllCourseData((first, last) => client.from("attempt_answers")
      .select("question_id, selected_option_id", { count: "exact" })
      .eq("attempt_id", attemptId).order("question_id").range(first, last)),
  ]);
  const answers = new Map(savedAnswers.map((answer) => [answer.question_id, answer.selected_option_id]));
  const position = attempt.resume_position === 0
    ? "review"
    : questions.find((question) => question.position === attempt.resume_position)?.id ?? null;
  return {
    ...base,
    questions: questions.map((question) => ({
      ...question, selected_option_id: answers.get(question.id) ?? null,
    })),
    feedback: [],
    topics: [],
    position,
    can_continue: questions.length > 0,
  };
}
