import "server-only";

import type { Tables } from "@/src/infrastructure/supabase/database.types";

export const versionFields = "id, title, summary, version_number, format";

export const enrollmentFields = "id, course_id, course_version_id";

export const currentVersion = `version:course_versions!courses_current_version_fkey(${versionFields})`;

export const pinnedVersion = `version:course_versions!enrollments_course_version_id_course_id_fkey(${versionFields})`;

export const completionRelation = "completion:course_completions!course_completions_enrollment_id_student_id_course_id_cour_fkey(id)";

export const activityRelations = `confirmations:lesson_progress!lesson_progress_enrollment_id_course_version_id_fkey(lesson_id),
  attempts:assessment_attempts!assessment_attempts_enrollment_id_student_id_course_versio_fkey(id)`;

export type StudentCourse = Pick<Tables<"courses">, "id"> &
  Pick<Tables<"course_versions">, "title" | "summary" | "version_number"> &
  { version_id: string; saved: boolean; enrolled: boolean };
