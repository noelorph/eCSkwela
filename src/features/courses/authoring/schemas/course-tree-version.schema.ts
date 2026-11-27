import { z } from "zod";
import { jsonFormField } from "../../shared/schemas/course-form-fields";
import { draftVersionForm } from "./draft-version.schema";

const revisions = z.record(z.uuid(), z.number().int().min(1).max(2_147_483_647));

export const courseTreeVersionForm = draftVersionForm.extend({
  assessment_revisions: jsonFormField(revisions),
});
