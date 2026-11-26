import { z } from "zod";
import { draftVersionForm } from "@/src/features/courses/authoring/draft-version-form";

export const createAssessmentForm = draftVersionForm.extend({ request_key: z.uuid() });
