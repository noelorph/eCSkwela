import "server-only";

import { readAllCourseData } from "@/src/features/courses/shared/queries/course-reads.server";
import { readCourseAccess } from "@/src/features/accounts/access/queries/read-course-access.server";
import type { Tables } from "@/src/infrastructure/supabase/database.types";
import {
  currentVersion, pinnedVersion, completionRelation, activityRelations,
} from "@/src/features/courses/catalogue/queries/course-selection";
import type { StudentCourse } from "@/src/features/courses/catalogue/queries/course-selection";

type SavedStudentCourse = StudentCourse | { id: string; unavailable: true };

type StudentEnrollment = Omit<StudentCourse, "saved" | "enrolled"> & {
  availability: Tables<"courses">["availability"];
  completed: boolean;
  started: boolean;
};

export async function listStudentSavedCourses(): Promise<SavedStudentCourse[]> {
  const access = await readCourseAccess("student");
  if (!access) return [];
  const { client, userId } = access;
  const bookmarks = await readAllCourseData((first, last) => client.from("course_bookmarks")
    .select(`course_id, course:courses!course_bookmarks_course_id_fkey(
      ${currentVersion}, enrollments!enrollments_course_id_fkey(id)
    )`, { count: "exact" })
    .eq("student_id", userId).eq("course.availability", "published").eq("course.enrollments.student_id", userId)
    .order("created_at", { ascending: false }).order("course_id").range(first, last));
  return bookmarks.map(({ course_id, course }) => {
    if (!course?.version) return { id: course_id, unavailable: true };
    return {
      id: course_id,
      version_id: course.version.id,
      title: course.version.title,
      summary: course.version.summary,
      version_number: course.version.version_number,
      saved: true,
      enrolled: course.enrollments.length > 0,
    };
  });
}

export async function listStudentEnrollments(): Promise<StudentEnrollment[]> {
  const access = await readCourseAccess("student");
  if (!access) return [];
  const { client, userId } = access;
  const enrollments = await readAllCourseData((first, last) => client.from("enrollments")
    .select(`course_id, course:courses!enrollments_course_id_fkey(availability),
      ${pinnedVersion}, ${completionRelation}, ${activityRelations}`,
      { count: "exact" })
    .eq("student_id", userId).limit(1, { referencedTable: "confirmations" }).limit(1, { referencedTable: "attempts" })
    .order("enrolled_at", { ascending: false }).order("id").range(first, last));
  return enrollments.flatMap(({ course_id, course, version, completion, confirmations, attempts }) => course && version ? [{
    id: course_id,
    version_id: version.id,
    title: version.title,
    summary: version.summary,
    version_number: version.version_number,
    availability: course.availability,
    completed: completion.length > 0,
    started: confirmations.length > 0 || attempts.length > 0,
  }] : []);
}
