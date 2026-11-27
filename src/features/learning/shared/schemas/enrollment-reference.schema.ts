import { z } from "zod";

export const courseReferenceSchema = z.object({ course_id: z.uuid() });

export const enrollmentReferenceSchema = courseReferenceSchema.extend({ enrollment_id: z.uuid() });
