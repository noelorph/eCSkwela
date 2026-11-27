import { z } from "zod";
import { versionFields } from "../../shared/schemas/course-form-fields";

export const draftVersionForm = z.object(versionFields);
