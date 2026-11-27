import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { readCourseAccess } from "@/src/features/accounts/access/queries/read-course-access.server";
import type { Database, Tables } from "@/src/infrastructure/supabase/database.types";
import { readAllCourseData, readCourseData } from "../../shared/queries/course-reads.server";
import {
  versionFields, enrollmentFields, currentVersion, pinnedVersion, completionRelation, activityRelations,
} from "./course-selection";
import type { StudentCourse } from "./course-selection";

export type StudentPrerequisite = { course_id: string; title: string | null; completed: boolean };

export type StudentCourseDetails = StudentCourse & {
  availability: Tables<"courses">["availability"];
  enrollment: Pick<Tables<"enrollments">, "id" | "course_id" | "course_version_id"> | null;
  prerequisite_count: number;
  prerequisites: StudentPrerequisite[];
  started: boolean;
};

export async function readPrerequisites(
  client: SupabaseClient<Database>, userId: string, versionId: string,
): Promise<StudentPrerequisite[]> {
  const prerequisites = await readAllCourseData((first, last) => client.from("course_prerequisites")
    .select(`prerequisite_course_id, course:courses!course_prerequisites_prerequisite_course_id_fkey(
      ${currentVersion}, enrollments!enrollments_course_id_fkey(${pinnedVersion}, ${completionRelation})
    )`, { count: "exact" })
    .eq("course_version_id", versionId).eq("course.enrollments.student_id", userId)
    .order("prerequisite_course_id").range(first, last));
  return prerequisites.map(({ prerequisite_course_id, course }) => {
    const enrollment = course?.enrollments[0];
    return {
      course_id: prerequisite_course_id,
      title: enrollment?.version?.title ?? course?.version?.title ?? null,
      completed: (enrollment?.completion.length ?? 0) > 0,
    };
  });
}

export async function readStudentCourse(courseId: string): Promise<StudentCourseDetails | null> {
  const access = await readCourseAccess("student");
  if (!access || !z.uuid().safeParse(courseId).success) return null;
  return readStudentCourseDetails(access.client, access.userId, courseId);
}

export async function readStudentCourseDetails(
  client: SupabaseClient<Database>, userId: string, courseId: string,
): Promise<StudentCourseDetails | null> {
  const [courseResponse, bookmarkResponse, enrollmentResponse] = await Promise.all([
    client.from("courses").select("id, availability, current_published_version_id").eq("id", courseId).maybeSingle(),
    client.from("course_bookmarks").select("course_id").eq("course_id", courseId).eq("student_id", userId).maybeSingle(),
    client.from("enrollments").select(`${enrollmentFields}, ${activityRelations}`).eq("course_id", courseId)
      .eq("student_id", userId).limit(1, { referencedTable: "confirmations" }).limit(1, { referencedTable: "attempts" }).maybeSingle(),
  ]);
  const record = readCourseData(courseResponse);
  if (!record) return null;
  const bookmark = readCourseData(bookmarkResponse);
  const enrollment = readCourseData(enrollmentResponse);

  const versionId = enrollment?.course_version_id ?? record.current_published_version_id;
  if (!versionId) return null;
  const [versionResponse, prerequisites] = await Promise.all([
    client.from("course_versions").select(versionFields).eq("id", versionId)
      .eq("course_id", courseId).not("published_at", "is", null).maybeSingle(),
    readPrerequisites(client, userId, versionId),
  ]);
  const version = readCourseData(versionResponse);
  if (!version) return null;
  return {
    id: record.id,
    version_id: version.id,
    title: version.title,
    summary: version.summary,
    version_number: version.version_number,
    availability: record.availability,
    prerequisite_count: prerequisites.length,
    prerequisites,
    saved: bookmark !== null,
    enrolled: enrollment !== null,
    enrollment: enrollment ? {
      id: enrollment.id, course_id: enrollment.course_id, course_version_id: enrollment.course_version_id,
    } : null,
    started: Boolean(enrollment && (enrollment.confirmations.length > 0 || enrollment.attempts.length > 0)),
  };
}
