import { z } from "zod";
import { versionFields } from "@/src/features/courses/course-form-fields";

export const loadLatestDraft = "This draft has changed. Reload the latest draft before making changes.";

export const draftVersionForm = z.object(versionFields);
