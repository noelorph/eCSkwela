import { z } from "zod";
import { versionFields } from "../../course-form-fields";

export const draftVersionForm = z.object(versionFields);
