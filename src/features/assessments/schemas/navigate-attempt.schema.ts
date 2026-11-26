import { z } from "zod";
import { attemptForm } from "./attempt-form.schema";

const optionalFormId = z.union([z.uuid(), z.literal("").transform(() => undefined)]).optional();

export const navigationForm = attemptForm.extend({
  destination: z.union([z.literal("review"), z.uuid()]),
  question_id: optionalFormId,
  selected_option_id: optionalFormId,
}).refine(({ question_id, selected_option_id }) => !selected_option_id || Boolean(question_id));
