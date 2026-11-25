import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { distinctIds, jsonFormField, versionFields } from "@/src/features/courses/course-form-fields";

const draftLesson = z.object({
  id: z.uuid(),
  title: z.string().trim().nullable(),
  body_markdown: z.string().nullable(),
  video_file_id: z.uuid().nullable().optional(),
  caption_file_id: z.uuid().nullable().optional(),
  transcript_markdown: z.string().nullable().optional(),
  source_ref: z.object({
    segment_id: z.uuid(),
    review_revision: z.number().int().min(0).max(2_147_483_647),
  }).optional(),
  required_for_completion: z.boolean().nullable(),
});

export type DraftLessonInput = z.infer<typeof draftLesson>;

export const courseDraftForm = z.object({
  ...versionFields,
  title: z.string().trim().optional(),
  summary: z.string().trim().optional(),
  lessons: jsonFormField(z.array(draftLesson).refine(
    (lessons) => new Set(lessons.map((lesson) => lesson.id)).size === lessons.length,
    "Each lesson must have a distinct identifier.",
  )).optional(),
  lesson_confirmation: z.enum(["", "student"]).optional(),
  prerequisite_course_ids: jsonFormField(distinctIds).optional(),
  topic_ids: jsonFormField(distinctIds).optional(),
  specialisation_ids: jsonFormField(distinctIds).optional(),
});

export async function saveCourseDraftChanges(client: SupabaseClient<Database>, input: z.infer<typeof courseDraftForm>) {
  return client.rpc("save_course_draft", {
    p_version_id: input.version_id,
    p_expected_revision: input.draft_revision,
    p_changes: {
      title: input.title,
      summary: input.summary,
      lessons: input.lessons?.map((lesson, index) => ({ ...lesson, position: index + 1 })),
      completion_policy: input.lesson_confirmation === undefined ? undefined : input.lesson_confirmation === "student"
        ? { version: 1, lesson_confirmation: "student" }
        : null,
      prerequisite_course_ids: input.prerequisite_course_ids,
      topic_ids: input.topic_ids,
      specialisation_ids: input.specialisation_ids,
    },
  });
}
