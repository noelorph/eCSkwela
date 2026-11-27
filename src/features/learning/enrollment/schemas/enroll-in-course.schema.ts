import { z } from "zod";
import { courseReferenceSchema } from "../../shared/schemas/enrollment-reference.schema";

export const enrollInCourseSchema = courseReferenceSchema.extend({ version_id: z.uuid() });

export const enrolledCourseResponseSchema = z.union([
  courseReferenceSchema,
  z.tuple([courseReferenceSchema]).transform(([row]) => row),
]);
