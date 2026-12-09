import "server-only";

import { readCourseAccess, type CourseClient } from "@/src/features/accounts/access/queries/read-course-access.server";
import { readAllCourseData } from "../../shared/queries/course-reads.server";
import { currentVersion } from "./course-selection";
import type { StudentCourse } from "./course-selection";

export async function listStudentCourses(): Promise<StudentCourse[]> {
  const access = await readCourseAccess("student");
  if (!access) return [];
  return readCatalogueCards(access.client, access.userId, false, false);
}

// Published version IDs identify immutable card metadata. Keep the revision
// projection small while preserving the list's ordering and visibility rules.
export async function readCatalogueCards(client: CourseClient, userId: string, enrolled: boolean, revisionOnly: boolean): Promise<StudentCourse[]> {
  const version = revisionOnly
    ? "version:course_versions!courses_current_version_fkey(id)"
    : currentVersion;
  const enrollment = enrolled ? "enrollments!enrollments_course_id_fkey!inner(id)" : "enrollments!enrollments_course_id_fkey(id)";
  const courses = await readAllCourseData((first, last) => client.from("courses")
    .select(`id, ${version}, bookmarks:course_bookmarks(course_id), ${enrollment}`, { count: "exact" })
    .eq("availability", "published").eq("bookmarks.student_id", userId).eq("enrollments.student_id", userId)
    .order("updated_at", { ascending: false }).order("id").range(first, last));
  return courses.flatMap(({ id, version: row, bookmarks, enrollments }) => row ? [{
    id,
    version_id: row.id,
    title: "title" in row ? row.title : null,
    summary: "summary" in row ? row.summary : null,
    version_number: "version_number" in row ? row.version_number : 0,
    saved: bookmarks.length > 0,
    enrolled: enrollments.length > 0,
  }] : []);
}
