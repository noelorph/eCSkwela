import "server-only";

import { z } from "zod";
import { readAssessmentPolicy } from "@/src/features/assessments/schemas/assessment-policy.schema";
import { readAllCourseData, readCourseData } from "@/src/features/courses/shared/queries/course-reads.server";
import { readCourseAccess } from "@/src/features/accounts/access/queries/read-course-access.server";
import { versionFields, enrollmentFields } from "@/src/features/courses/catalogue/queries/course-selection";
import { readPrerequisites } from "@/src/features/courses/catalogue/queries/get-student-course.server";
import {
  resultFields, attemptResult, remainingAttempts,
} from "@/src/features/assessments/queries/get-attempt-results.server";
import { readStudentCourseBadge } from "../../progress/queries/get-student-course-badge.server";

const lessonFields = "id, position, title, body_markdown, required_for_completion, video_file_id, caption_file_id, transcript_markdown";

export async function readStudentStudy(courseId: string) {
  const access = await readCourseAccess("student");
  if (!access || !z.uuid().safeParse(courseId).success) return null;
  const { client, userId } = access;
  const [courseResponse, enrollmentResponse] = await Promise.all([
    client.from("courses").select("id, availability").eq("id", courseId)
      .in("availability", ["published", "archived"]).maybeSingle(),
    client.from("enrollments").select(enrollmentFields)
      .eq("course_id", courseId).eq("student_id", userId).maybeSingle(),
  ]);
  const course = readCourseData(courseResponse);
  const enrollment = readCourseData(enrollmentResponse);
  if (!course || !enrollment) return null;

  const versionId = enrollment.course_version_id;
  const [versionResponse, lessons, progress, assessments, attempts, badge, prerequisites] =
    await Promise.all([
      client.from("course_versions").select(versionFields).eq("id", versionId)
        .eq("course_id", courseId).not("published_at", "is", null).maybeSingle(),
      readAllCourseData((first, last) => client.from("lessons").select(lessonFields, { count: "exact" })
        .eq("course_version_id", versionId).order("position").range(first, last)),
      readAllCourseData((first, last) => client.from("lesson_progress").select("lesson_id", { count: "exact" })
        .eq("enrollment_id", enrollment.id).order("lesson_id").range(first, last)),
      readAllCourseData((first, last) => client.from("assessment_versions")
        .select("id, title, required_for_completion, policy, passing_percentage_text:policy->>passing_percentage, questions(count)", { count: "exact" })
        .eq("course_version_id", versionId).not("published_at", "is", null)
        .order("created_at").order("id").range(first, last)),
      readAllCourseData((first, last) => client.from("assessment_attempts")
        .select(`${resultFields}, assessment_version_id`, { count: "exact" })
        .eq("enrollment_id", enrollment.id).eq("student_id", userId)
        .order("attempt_number", { ascending: false }).order("id").range(first, last)),
      readStudentCourseBadge(client, userId, courseId),
      readPrerequisites(client, userId, versionId),
    ]);
  const version = readCourseData(versionResponse);
  if (!version) return null;
  const confirmed = new Set(progress.map((row) => row.lesson_id));
  const resumeLesson = lessons.find((lesson) => lesson.required_for_completion && !confirmed.has(lesson.id)) ?? lessons[0];
  const attemptsByAssessment = Map.groupBy(attempts, ({ assessment_version_id }) => assessment_version_id);

  return {
    course: {
      id: course.id, version_id: version.id, title: version.title,
      version_number: version.version_number, format: version.format,
    },
    prerequisite_count: prerequisites.length,
    prerequisites,
    enrollment,
    resume_lesson_id: resumeLesson?.id ?? null,
    lessons: lessons.map((lesson) => ({ ...lesson, confirmed: confirmed.has(lesson.id) })),
    assessments: assessments.map((assessment) => {
      const assessmentAttempts = attemptsByAssessment.get(assessment.id) ?? [];
      const latest = assessmentAttempts[0];
      const policy = readAssessmentPolicy(assessment.policy, assessment.passing_percentage_text);
      return {
        id: assessment.id,
        title: assessment.title,
        required_for_completion: assessment.required_for_completion,
        question_count: assessment.questions[0]?.count ?? 0,
        policy,
        remaining_attempts: remainingAttempts(policy?.attempt_limit, latest?.attempt_number ?? 0),
        attempt_id: latest?.id ?? null,
        in_progress: latest?.submitted_at === null,
        passed: assessmentAttempts.some((attempt) => attempt.passed === true),
        results: assessmentAttempts.filter(({ submitted_at }) => submitted_at).map(attemptResult),
      };
    }),
    badge,
  };
}
