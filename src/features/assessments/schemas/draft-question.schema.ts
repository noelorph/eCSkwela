import { z } from "zod";

const questionReferenceIds = z.array(z.uuid()).refine(
  (ids) => new Set(ids).size === ids.length,
  "Select each item only once.",
);

export const draftQuestion = z.object({
  id: z.uuid(),
  type: z.enum(["multiple_choice", "true_false"]).nullable(),
  prompt: z.string().nullable(),
  options: z.array(z.object({ id: z.uuid(), text: z.string() })),
  correct_option_id: z.uuid().nullable(),
  explanation: z.string().nullable(),
  topic_ids: questionReferenceIds,
  lesson_ids: questionReferenceIds,
}).refine(
  (question) => question.correct_option_id === null ||
    question.options.some((option) => option.id === question.correct_option_id),
  { path: ["correct_option_id"], message: "Choose a correct answer from this question's options." },
);

export type DraftQuestionInput = z.infer<typeof draftQuestion>;
