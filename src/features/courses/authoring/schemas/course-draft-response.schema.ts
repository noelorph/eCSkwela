import { z } from "zod";

export const completionPolicySchema = z.object({ version: z.literal(1), lesson_confirmation: z.literal("student") });

export const ownedLessonSourcesSchema = z.array(z.object({
  lesson_id: z.uuid(),
  source_file_id: z.uuid(),
  original_filename: z.string(),
  confirmed_text: z.string(),
  source_review_revision: z.number().int().nonnegative(),
  confirmed_at: z.iso.datetime({ offset: true }),
  position: z.number().int().positive(),
  page_number: z.number().int().positive().nullable(),
  slide_number: z.number().int().positive().nullable(),
  method: z.enum(["native", "ocr"]),
}));
