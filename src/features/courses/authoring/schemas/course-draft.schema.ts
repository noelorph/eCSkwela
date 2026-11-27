import { z } from "zod";
import { distinctIds, jsonFormField } from "../../shared/schemas/course-form-fields";
import { draftVersionForm } from "./draft-version.schema";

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

export const courseDraftForm = draftVersionForm.extend({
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

export type CourseDraftInput = z.infer<typeof courseDraftForm>;
