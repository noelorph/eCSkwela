import "server-only";

import { readCourseAccess } from "@/src/features/accounts/access/queries/read-course-access.server";
import { readAllCourseData } from "@/src/features/courses/shared/queries/course-reads.server";
import { badgeFields, badgeSchema, type Badge } from "../schemas/completion-badge.schema";

export async function listStudentBadges(): Promise<Badge[]> {
  const access = await readCourseAccess("student");
  if (!access) return [];
  const { client, userId } = access;
  const badges = await readAllCourseData((first, last) => client.from("completion_badges").select(badgeFields, { count: "exact" })
    .eq("student_id", userId).order("completed_at", { ascending: false }).order("completion_id").range(first, last));
  return badgeSchema.array().parse(badges);
}
