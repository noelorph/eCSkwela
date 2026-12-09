import "server-only";

import { readCourseAccess, type CourseClient } from "@/src/features/accounts/access/queries/read-course-access.server";
import { currentVersion } from "@/src/features/courses/catalogue/queries/course-selection";
import { readAllCourseData } from "@/src/features/courses/shared/queries/course-reads.server";

import type { CatalogueCard } from "@/src/features/courses/catalogue/catalogue-entry";

export async function listStudentSavedCourses(): Promise<CatalogueCard[]> {
  const access = await readCourseAccess("student");
  if (!access) return [];
  return readSavedCatalogueCards(access.client, access.userId, false);
}

export async function readSavedCatalogueCards(client: CourseClient, userId: string, revisionOnly: boolean): Promise<CatalogueCard[]> {
  const version = revisionOnly ? "version:course_versions!courses_current_version_fkey(id)" : currentVersion;
  const bookmarks = await readAllCourseData((first, last) => client.from("course_bookmarks")
    .select(`course_id, course:courses!course_bookmarks_course_id_fkey(
      ${version}, enrollments!enrollments_course_id_fkey(id)
    )`, { count: "exact" })
    .eq("student_id", userId).eq("course.availability", "published").eq("course.enrollments.student_id", userId)
    .order("created_at", { ascending: false }).order("course_id").range(first, last));
  return bookmarks.map(({ course_id, course }) => {
    if (!course?.version) return { id: course_id, unavailable: true };
    return {
      id: course_id,
      version_id: course.version.id,
      title: "title" in course.version ? course.version.title : null,
      summary: "summary" in course.version ? course.version.summary : null,
      version_number: "version_number" in course.version ? course.version.version_number : 0,
      saved: true,
      enrolled: course.enrollments.length > 0,
    };
  });
}
