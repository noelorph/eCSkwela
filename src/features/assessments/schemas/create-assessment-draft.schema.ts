import { z } from "zod";
import { draftVersionForm } from "@/src/features/courses/authoring/schemas/draft-version.schema";

export const createAssessmentForm = draftVersionForm.extend({ request_key: z.uuid() });
