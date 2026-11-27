import "server-only";

import { z } from "zod";
import { readAllCourseData } from "@/src/features/courses/shared/queries/course-reads.server";
import { readCourseAccess } from "@/src/features/accounts/access/queries/read-course-access.server";
import type { Tables } from "@/src/infrastructure/supabase/database.types";
import { readStudentCourseDetails } from "@/src/features/courses/catalogue/queries/get-student-course.server";
import type { StudentPrerequisite, StudentCourseDetails } from "@/src/features/courses/catalogue/queries/get-student-course.server";
import {
  readSubmittedCourseAttempts, courseAttemptResult,
} from "@/src/features/assessments/queries/get-attempt-results.server";
import type { CourseAttemptResult } from "@/src/features/assessments/queries/get-attempt-results.server";
import type { Badge } from "../schemas/completion-badge.schema";
import { readStudentCourseBadge } from "./get-student-course-badge.server";

type StudentCourseProgress = {
  course: Pick<StudentCourseDetails, "id" | "version_id" | "title" | "version_number" | "availability">;
  enrollment_id: string;
  lessons: Array<Pick<Tables<"lessons">, "id" | "title"> & { confirmed: boolean }>;
  assessments: Array<Pick<Tables<"assessment_versions">, "id" | "title"> & { passed: boolean }>;
  prerequisites: StudentPrerequisite[];
  badge: Badge | null;
  results: CourseAttemptResult[];
  canRecheckCompletion: boolean;
  started: boolean;
};

export async function readStudentCourseProgress(courseId: string): Promise<StudentCourseProgress | null> {
  const access = await readCourseAccess("student");
  if (!access || !z.uuid().safeParse(courseId).success) return null;
  const { client, userId } = access;
  const details = await readStudentCourseDetails(client, userId, courseId);
  if (!details?.enrollment) return null;
  const { id, version_id, title, version_number, availability, enrollment, prerequisites, started } = details;
  const [badge, attempts] = await Promise.all([
    readStudentCourseBadge(client, userId, courseId),
    readSubmittedCourseAttempts(client, userId, courseId),
  ]);
  const base = {
    course: { id, version_id, title, version_number, availability },
    enrollment_id: enrollment.id,
    prerequisites,
    badge,
    results: attempts.map(courseAttemptResult),
    started,
  };
  if (availability !== "published" && availability !== "archived") {
    return { ...base, lessons: [], assessments: [], canRecheckCompletion: false };
  }

  const [requiredLessons, confirmations, requiredAssessments] = await Promise.all([
    readAllCourseData((first, last) => client.from("lessons").select("id, title", { count: "exact" })
      .eq("course_version_id", version_id).eq("required_for_completion", true).order("position").range(first, last)),
    readAllCourseData((first, last) => client.from("lesson_progress").select("lesson_id", { count: "exact" })
      .eq("enrollment_id", enrollment.id).order("lesson_id").range(first, last)),
    readAllCourseData((first, last) => client.from("assessment_versions").select("id, title", { count: "exact" })
      .eq("course_version_id", version_id).eq("required_for_completion", true).not("published_at", "is", null)
      .order("created_at").order("id").range(first, last)),
  ]);
  const confirmed = new Set(confirmations.map(({ lesson_id }) => lesson_id));
  const passed = new Set(attempts.filter((attempt) => attempt.passed === true).map(({ assessment_version_id }) => assessment_version_id));
  const lessons = requiredLessons.map((lesson) => ({ ...lesson, confirmed: confirmed.has(lesson.id) }));
  const assessments = requiredAssessments.map((assessment) => ({ ...assessment, passed: passed.has(assessment.id) }));
  return {
    ...base,
    lessons,
    assessments,
    canRecheckCompletion: !badge && lessons.every((lesson) => lesson.confirmed) &&
      assessments.every((assessment) => assessment.passed) && prerequisites.every((prerequisite) => prerequisite.completed),
  };
}
