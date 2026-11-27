import "server-only";

import { z } from "zod";
import { readCourseAccess } from "@/src/features/accounts/access/queries/read-course-access.server";
import { readCourseData } from "@/src/features/courses/shared/queries/course-reads.server";
import { professorCourseRosterSchema, type ProfessorCourseRoster } from "../schemas/professor-course-roster.schema";

type ProfessorCourseProgress = {
  course: { id: string; title: string; version_id: string };
  counts: { enrolled: number; inProgress: number; completed: number };
  roster: ProfessorCourseRoster;
};

export async function readProfessorCourseProgress(courseId: string): Promise<ProfessorCourseProgress | null> {
  const access = await readCourseAccess("professor");
  if (!access || !z.uuid().safeParse(courseId).success) return null;
  const { client, userId } = access;
  const courseResponse = await client.from("courses")
    .select("id, version:course_versions!courses_current_version_fkey(id, title)")
    .eq("id", courseId).eq("professor_id", userId).maybeSingle();
  const course = readCourseData(courseResponse);
  if (!course?.version?.title) return null;

  const rosterResponse = await client.rpc("professor_course_roster_snapshot", { p_course_id: courseId });
  const roster = professorCourseRosterSchema.parse(readCourseData(rosterResponse));
  return {
    course: { id: course.id, title: course.version.title, version_id: course.version.id },
    counts: {
      enrolled: roster.length,
      inProgress: roster.filter(({ status }) => status === "in_progress").length,
      completed: roster.filter(({ status }) => status === "completed").length,
    },
    roster,
  };
}
