import { z } from "zod";
import { correctImportInput, ExtractionReview } from "../../../../infrastructure/processing/import-contract.ts";
import type { ConfirmedGenerationSource } from "../../../../infrastructure/processing/import-contract.ts";
import { draftQuestion } from "../../../assessments/schemas/draft-question.schema.ts";
import { draftLesson } from "../schemas/draft-lesson.schema.ts";
import { revisionReply, revisionTarget } from "./revision-contract.ts";
import { courseWorkspaceFitsSave } from "../schemas/course-workspace-limit.ts";

export const questionType = z.enum(["multiple_choice", "true_false"]);
export type QuestionType = z.infer<typeof questionType>;
type GenerationPreference =
  | { state: "needs_clarification"; types: [] }
  | { state: "ready"; types: [QuestionType, ...QuestionType[]] };

export function generationPreference(types: readonly QuestionType[]): GenerationPreference {
  const [first, ...others] = types;
  return first ? { state: "ready", types: [first, ...others] } : { state: "needs_clarification", types: [] };
}
export const questionTypeLabels: Record<QuestionType, string> = {
  multiple_choice: "Multiple choice",
  true_false: "True/false",
};
function distinct<T>(values: T[]): boolean {
  return new Set(values).size === values.length;
}
export const questionTypes = z.array(questionType).max(2).refine(distinct);
const revision = z.int().min(0).max(2_147_483_647);
export const generationInput = correctImportInput.extend({
  draftId: z.uuid(), preferenceRevision: revision, requestKey: z.uuid(),
});
export type GenerationInput = z.infer<typeof generationInput>;
export const generationStatus = z.object({
  id: z.uuid(),
  state: z.enum(["queued", "running", "failed", "succeeded"]),
  failure_code: z.string().nullable(),
  dispatch_mode: z.enum(["simulated", "live"]).optional(),
});
export type GenerationStatus = z.infer<typeof generationStatus>;
export const generationReceipt = z.object({ review: ExtractionReview, job: generationStatus });
export const generationChat = z.object({
  revision,
  types: questionTypes,
  generatedTargets: z.array(revisionTarget).optional(),
  turns: z.array(z.object({ id: z.uuid(), message: z.string(), reply: z.string(), revisionReply: revisionReply.optional() })),
});
export type GenerationChat = z.infer<typeof generationChat>;

const line = z.string().trim().min(1).refine((value) => !value.includes("\0"));
const key = line.max(100);
const references = z.array(line).min(1).refine(distinct);
const topicIds = z.array(z.uuid()).min(1).refine(distinct);
export const generationOutput = z.strictObject({
  title: line,
  summary: line,
  lessons: z.array(z.strictObject({
    key, title: line, body_markdown: line, source_refs: references,
  })).min(1),
  assessment: z.strictObject({
    title: line,
    questions: z.array(z.strictObject({
      type: questionType, prompt: line, explanation: line, lesson_keys: references,
      topic_ids: topicIds, source_refs: references, correct_key: key,
      options: z.array(z.strictObject({ key, text: line })).min(2),
    })).min(1),
  }),
});

export type GenerationRequest = {
  source: ConfirmedGenerationSource;
  types: readonly QuestionType[];
  topics: readonly { id: string; name: string }[];
};
export type GenerationOutput = z.infer<typeof generationOutput>;

export function validateGeneration(raw: unknown, request: GenerationRequest, requireFigureQuestion = false) {
  const result = generationOutput.parse(raw);
  if (requireFigureQuestion) {
    const figureNotes = request.source.passages.filter((passage) =>
      passage.method === "professor" && /^figure\s+3\b/i.test(passage.figure_label ?? ""));
    const figures = figureNotes.length ? figureNotes : request.source.passages.filter(({ text }) =>
      /^figure\s+3\b/im.test(text));
    if (figures.length && !result.assessment.questions.some(({ source_refs }) =>
      figures.some(({ reference }) => source_refs.includes(reference)))) {
      throw new Error("The assessment is missing a citation to the confirmed Figure 3 passage.");
    }
  }
  const sources = new Map(request.source.passages.map((passage) => [passage.reference, passage]));
  const topics = new Set(request.topics.map(({ id }) => id));
  const lessonIds = new Map(result.lessons.map(({ key }) => [key, crypto.randomUUID()]));
  const produced = new Set(result.assessment.questions.map(({ type }) => type));
  if (lessonIds.size !== result.lessons.length || produced.size !== request.types.length ||
      !request.types.every((type) => produced.has(type))) throw new Error("Unexpected generated lessons or question types.");

  const lessons = result.lessons.map(({ key, title, body_markdown, source_refs }, index) => {
    if (!source_refs.every((ref) => sources.has(ref))) throw new Error("Unknown lesson source.");
    const segment = source_refs.map((ref) => sources.get(ref)).find((ref) => ref && ref.method !== "professor");
    return {
      ...draftLesson.parse({
        id: lessonIds.get(key), title, body_markdown, required_for_completion: null,
        ...(segment ? { source_ref: { segment_id: segment.segment_id, review_revision: request.source.review_revision } } : {}),
      }),
      position: index + 1, source_refs,
    };
  });
  const questions = result.assessment.questions.map((question, index) => {
    const optionIds = new Map(question.options.map(({ key }) => [key, crypto.randomUUID()]));
    const correctId = optionIds.get(question.correct_key);
    const texts = question.options.map(({ text }) => text.toLowerCase());
    if (!correctId || optionIds.size !== question.options.length || !distinct(texts) ||
        (question.type === "true_false" && (texts.length !== 2 || !texts.includes("true") || !texts.includes("false"))) ||
        !question.lesson_keys.every((key) => lessonIds.has(key)) ||
        !question.topic_ids.every((id) => topics.has(id)) ||
        !question.source_refs.every((ref) => sources.has(ref))) throw new Error("Invalid generated question.");
    const options = question.options.map(({ key, text }, position) => ({
      id: optionIds.get(key), text, position: position + 1,
    }));
    return {
      ...draftQuestion.parse({
        id: crypto.randomUUID(), type: question.type, prompt: question.prompt, explanation: question.explanation,
        options, correct_option_id: correctId, topic_ids: question.topic_ids,
        lesson_ids: question.lesson_keys.map((key) => lessonIds.get(key)),
      }),
      options, position: index + 1, source_refs: question.source_refs,
    };
  });
  const changes = {
    course: { title: result.title, summary: result.summary, lessons },
    assessment: { title: result.assessment.title, questions },
  };
  if (!courseWorkspaceFitsSave(changes)) throw new Error("Generated draft exceeds the workspace limit.");
  return changes;
}
