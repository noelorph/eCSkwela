import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { readAllCourseData } from "@/src/features/courses/shared/queries/course-reads.server";
import { readCourseAccess } from "@/src/features/accounts/access/queries/read-course-access.server";
import type { Database, Tables } from "@/src/infrastructure/supabase/database.types";

export const resultFields = "id, attempt_number, submitted_at, correct_count, question_count, passed";

const attemptEnrollment = "enrollment:enrollments!assessment_attempts_enrollment_id_student_id_course_versio_fkey";

type AttemptResult = Pick<Tables<"assessment_attempts">,
  "id" | "attempt_number" | "submitted_at" | "correct_count" | "question_count" | "passed">;

export type CourseAttemptResult = AttemptResult & { assessment_title: string | null };

export function attemptResult({ id, attempt_number, submitted_at, correct_count, question_count, passed }: AttemptResult): AttemptResult {
  return { id, attempt_number, submitted_at, correct_count, question_count, passed };
}

export function remainingAttempts(limit: number | "unlimited" | undefined, attemptsStarted: number): number | null {
  return typeof limit === "number" ? Math.max(0, limit - attemptsStarted) : null;
}

export async function readSubmittedCourseAttempts(client: SupabaseClient<Database>, userId: string, courseId: string) {
  return readAllCourseData((first, last) => client.from("assessment_attempts")
    .select(`${resultFields}, assessment_version_id, ${attemptEnrollment}!inner(course_id),
      assessment:assessment_versions!assessment_attempts_assessment_version_id_purpose_fkey(title)`, { count: "exact" })
    .eq("student_id", userId).eq("purpose", "course").eq("enrollment.course_id", courseId)
    .not("submitted_at", "is", null).order("submitted_at", { ascending: false }).order("id").range(first, last));
}

export function courseAttemptResult(attempt: AttemptResult & { assessment: { title: string | null } | null }): CourseAttemptResult {
  return { ...attemptResult(attempt), assessment_title: attempt.assessment?.title ?? null };
}

export async function listStudentCourseAttemptResults(courseId: string): Promise<CourseAttemptResult[]> {
  const access = await readCourseAccess("student");
  if (!access || !z.uuid().safeParse(courseId).success) return [];
  const attempts = await readSubmittedCourseAttempts(access.client, access.userId, courseId);
  return attempts.map(courseAttemptResult);
}
