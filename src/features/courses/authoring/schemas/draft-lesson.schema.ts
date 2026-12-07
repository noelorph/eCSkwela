import { z } from "zod";

export const draftLesson = z.object({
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
