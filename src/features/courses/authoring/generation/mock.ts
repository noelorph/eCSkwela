import type { GenerationOutput, GenerationRequest } from "./contract.ts";

export function simulatedSourceLocation(text: string, page: number | null, figure?: string): string {
  const label = figure ?? text.trim().split("\n")[0].slice(0, 120);
  return page ? `page ${page}, ${label}` : label;
}

export function simulatedDraft({ source, types, topics }: GenerationRequest): GenerationOutput {
  const topic = topics[0];
  if (!topic || !source.passages.length) throw new Error("Source or catalogue is empty.");
  // The simulator follows the source structure, including professor-supplied figure descriptions.
  const title = (source.passages[0].text.trim().split("\n")[0] || "Teaching material").slice(0, 120);
  const lessons = source.passages.map((passage, index) => ({
    key: `lesson-${index + 1}`,
    title: passage.method === "professor" && passage.figure_label
      ? passage.figure_label : passage.text.trim().split("\n")[0].slice(0, 120),
    body_markdown: passage.text,
    source_refs: [passage.reference],
  }));
  return {
    title,
    summary: `Study the material and source examples in ${title}.`,
    lessons,
    assessment: {
      title: `${title} assessment`,
      questions: lessons.flatMap((lesson, index) => {
        const passage = source.passages[index];
        const location = simulatedSourceLocation(passage.text, passage.page_number,
          passage.method === "professor" ? passage.figure_label : undefined);
        const explanation = passage.text.trim();
        return types.map((type) => ({
          type,
          prompt: type === "multiple_choice"
            ? `Which statement reflects the source at ${location}?`
            : `True or false, according to ${location}? ${explanation}`,
          options: type === "multiple_choice"
            ? [{ key: "correct", text: explanation },
              { key: "other", text: "The source gives no information about this material." }]
            : [{ key: "correct", text: "True" }, { key: "other", text: "False" }],
          correct_key: "correct", explanation, topic_ids: [topic.id],
          lesson_keys: [lesson.key], source_refs: lesson.source_refs,
        }));
      }),
    },
  };
}
