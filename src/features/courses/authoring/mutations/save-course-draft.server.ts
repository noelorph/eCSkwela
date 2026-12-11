import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import type { DatabaseResponse } from "../../shared/queries/course-reads.server";
import type { CourseDraftInput } from "../schemas/course-draft.schema";

type SavedCourseDraft = Database["public"]["Functions"]["save_course_draft"]["Returns"];

export function courseDraftChanges(input: Omit<CourseDraftInput, "version_id" | "draft_revision">) {
  return {
    title: input.title,
    summary: input.summary,
    lessons: input.lessons?.map((lesson, index) => ({ ...lesson, position: index + 1 })),
    completion_policy: input.lesson_confirmation === undefined ? undefined : input.lesson_confirmation === "student"
      ? { version: 1, lesson_confirmation: "student" }
      : null,
    prerequisite_course_ids: input.prerequisite_course_ids,
    topic_ids: input.topic_ids,
    specialisation_ids: input.specialisation_ids,
  };
}

export async function saveCourseDraftChanges(
  client: SupabaseClient<Database>, input: CourseDraftInput,
): Promise<DatabaseResponse<SavedCourseDraft>> {
  return client.rpc("save_course_draft", {
    p_version_id: input.version_id,
    p_expected_revision: input.draft_revision,
    p_changes: courseDraftChanges(input),
  });
}
