import "server-only";

import { readCourseAccess } from "@/src/features/accounts/access/queries/read-course-access.server";
import { currentVersion, type StudentCourse } from "@/src/features/courses/catalogue/queries/course-selection";
import { readAllCourseData } from "@/src/features/courses/shared/queries/course-reads.server";

type SavedStudentCourse = StudentCourse | { id: string; unavailable: true };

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
