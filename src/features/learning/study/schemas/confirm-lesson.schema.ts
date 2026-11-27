import { z } from "zod";
import { enrollmentReferenceSchema } from "../../shared/schemas/enrollment-reference.schema";

export const confirmLessonSchema = enrollmentReferenceSchema.extend({ lesson_id: z.uuid() });
