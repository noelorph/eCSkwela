import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { readAllCourseData, readCourseData } from "@/src/features/courses/shared/queries/course-reads.server";
import { readCourseAccess } from "@/src/features/accounts/access/queries/read-course-access.server";
import type { Database } from "@/src/infrastructure/supabase/database.types";

const badgeFields = "completion_id, course_id, course_version_id, title, completed_at";

const badgeSchema = z.object({
  completion_id: z.uuid(),
  course_id: z.uuid(),
  course_version_id: z.uuid(),
  title: z.string(),
  completed_at: z.iso.datetime({ offset: true }),
});

export type Badge = z.infer<typeof badgeSchema>;

export async function listStudentBadges(): Promise<Badge[]> {
  const access = await readCourseAccess("student");
  if (!access) return [];
  const { client, userId } = access;
  const badges = await readAllCourseData((first, last) => client.from("completion_badges").select(badgeFields, { count: "exact" })
    .eq("student_id", userId).order("completed_at", { ascending: false }).order("completion_id").range(first, last));
  return badgeSchema.array().parse(badges);
}

export async function readStudentCourseBadge(client: SupabaseClient<Database>, userId: string, courseId: string): Promise<Badge | null> {
  const response = await client.from("completion_badges").select(badgeFields)
    .eq("course_id", courseId).eq("student_id", userId).maybeSingle();
  return badgeSchema.nullable().parse(readCourseData(response));
}
