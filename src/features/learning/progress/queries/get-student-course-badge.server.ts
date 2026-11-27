import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { readCourseData } from "@/src/features/courses/shared/queries/course-reads.server";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { badgeFields, badgeSchema, type Badge } from "../schemas/completion-badge.schema";

export async function readStudentCourseBadge(
  client: SupabaseClient<Database>, userId: string, courseId: string,
): Promise<Badge | null> {
  const response = await client.from("completion_badges").select(badgeFields)
    .eq("course_id", courseId).eq("student_id", userId).maybeSingle();
  return badgeSchema.nullable().parse(readCourseData(response));
}
