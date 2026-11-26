import { z } from "zod";
import { enrollmentForm } from "@/src/features/learning/enrollment/enrollment-form";

export const startAttemptForm = enrollmentForm.extend({ version_id: z.uuid() });
