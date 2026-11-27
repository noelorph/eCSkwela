import "server-only";

import { readCourseAccess } from "@/src/features/accounts/access/queries/read-course-access.server";
import { readAllCourseData } from "../../shared/queries/course-reads.server";
import { currentVersion } from "./course-selection";
import type { StudentCourse } from "./course-selection";

export async function listStudentCourses(): Promise<StudentCourse[]> {
  const access = await readCourseAccess("student");
  if (!access) return [];
  const { client, userId } = access;

  const courses = await readAllCourseData((first, last) => client.from("courses")
    .select(`id, ${currentVersion}, bookmarks:course_bookmarks(course_id), enrollments!enrollments_course_id_fkey(id)`,
      { count: "exact" })
    .eq("availability", "published").eq("bookmarks.student_id", userId).eq("enrollments.student_id", userId)
    .order("updated_at", { ascending: false }).order("id").range(first, last));
  return courses.flatMap(({ id, version, bookmarks, enrollments }) => version ? [{
    id,
    version_id: version.id,
    title: version.title,
    summary: version.summary,
    version_number: version.version_number,
    saved: bookmarks.length > 0,
    enrolled: enrollments.length > 0,
  }] : []);
}
