import { z } from "zod";
import { enrollmentReferenceSchema } from "@/src/features/learning/shared/schemas/enrollment-reference.schema";

export const startAttemptForm = enrollmentReferenceSchema.extend({ version_id: z.uuid() });
