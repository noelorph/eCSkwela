import { z } from "zod";
import { distinctIds, jsonFormField } from "../../shared/schemas/course-form-fields";
import { draftVersionForm } from "./draft-version.schema";

import { draftLesson } from "./draft-lesson.schema";
export type { DraftLessonInput } from "./draft-lesson.schema";

export const draftLessons = z.array(draftLesson).refine(
  (lessons) => new Set(lessons.map((lesson) => lesson.id)).size === lessons.length,
  "Each lesson must have a distinct identifier.",
);

export const courseDraftForm = draftVersionForm.extend({
  title: z.string().trim().optional(),
  summary: z.string().trim().optional(),
  lessons: jsonFormField(draftLessons).optional(),
  lesson_confirmation: z.enum(["", "student"]).optional(),
  prerequisite_course_ids: jsonFormField(distinctIds).optional(),
  topic_ids: jsonFormField(distinctIds).optional(),
  specialisation_ids: jsonFormField(distinctIds).optional(),
});

export type CourseDraftInput = z.infer<typeof courseDraftForm>;
