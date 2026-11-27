import "server-only";

import { readCourseAccess } from "@/src/features/accounts/access/queries/read-course-access.server";
import {
  activityRelations, completionRelation, pinnedVersion, type StudentCourse,
} from "@/src/features/courses/catalogue/queries/course-selection";
import { readAllCourseData } from "@/src/features/courses/shared/queries/course-reads.server";
import type { Tables } from "@/src/infrastructure/supabase/database.types";

type StudentEnrollment = Omit<StudentCourse, "saved" | "enrolled"> & {
  availability: Tables<"courses">["availability"];
  completed: boolean;
  started: boolean;
};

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
