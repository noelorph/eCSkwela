import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";
import { readCurrentAccess } from "./read-current-access.server";
import type { Database } from "@/src/infrastructure/supabase/database.types";

export type CourseRole = "professor" | "student";

export type CourseClient = SupabaseClient<Database>;

// Reuse the verified access check during the render. Mutations still check independently.
export const readCoursePageAccess = cache(() => readCurrentAccess());

export async function readCourseAccess(role: CourseRole): Promise<{ client: CourseClient; userId: string } | null> {
  const current = await readCoursePageAccess();
  if (current.status !== "granted" || current.access.role !== role) return null;
  return current.access;
}
