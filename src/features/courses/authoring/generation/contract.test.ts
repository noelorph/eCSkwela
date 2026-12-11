import { expect, test } from "vitest";
import { validateGeneration } from "./contract";
import type { GenerationRequest, QuestionType } from "./contract";
import { simulatedDraft } from "./mock";

const id = "61d7ffcc-52a0-47b5-9f48-81aac84a1eb0";
const segment = "00c7327d-d638-440f-9574-a319cc6a608e";
const addition = "67e6b161-ee6a-48bb-a6fb-6daca91f1df7";
const explanation = "Either a partial or full scholarship satisfies the scholarship branch. The student must also make arrangements for higher learning and meet the other higher-learning requirements.";
function request(types: QuestionType[]): GenerationRequest {
  return {
    types,
    topics: [{ id, name: "Logical operators" }],
    source: {
      draft_id: id, draft_revision: 1, file_id: id, run_id: id, review_revision: 1,
      passages: [{ reference: `${segment}/${addition}`, segment_id: segment, addition_id: addition,
        position: 3, page_number: 3, slide_number: null, method: "professor", text: explanation, figure_label: "Figure 3" }],
    },
  };
}

test.each<[QuestionType[]]>([
  [["multiple_choice"]], [["true_false"]], [["multiple_choice", "true_false"]],
])("FR-ASSESS-01/02 preserves Figure 3 and returns the requested formats %j", (types) => {
  const input = request(types);
  const changes = validateGeneration(simulatedDraft(input), input);
  expect(changes.assessment.questions.map((item) => item.type)).toEqual(types);
  for (const question of changes.assessment.questions) {
    expect(question.prompt).toContain("page 3, Figure 3");
    expect(question.explanation).toBe(explanation);
    expect(question.source_refs).toEqual([`${segment}/${addition}`]);
    expect(question.lesson_ids).toEqual([changes.course.lessons[0].id]);
    expect(question.options.find(({ id }) => id === question.correct_option_id)?.text).toBe(
      question.type === "true_false" ? "True" : explanation,
    );
  }
  expect(changes.course.lessons[0].required_for_completion).toBeNull();
  expect(changes.assessment).not.toHaveProperty("policy");
});

test("FR-ASSESS-02 uses the corrected Figure 3 rule even when it reverses the example", () => {
  const input = request(["multiple_choice", "true_false"]);
  const correction = "Both a partial and a full scholarship are required. The student must also make arrangements for higher learning and meet the other higher-learning requirements.";
  input.source.passages[0].text = correction;
  const [multipleChoice, trueFalse] = validateGeneration(simulatedDraft(input), input).assessment.questions;
  expect(multipleChoice.options.find(({ id }) => id === multipleChoice.correct_option_id)?.text).toBe(correction);
  expect(trueFalse.prompt).toContain(correction);
  expect(trueFalse.explanation).toBe(correction);
});

test("FR-COURSE-05 rejects invalid output before persistence", () => {
  const input = request(["multiple_choice", "true_false"]);
  const invalidEdits: Array<(value: ReturnType<typeof simulatedDraft>) => void> = [
    (value) => value.lessons.push(value.lessons[0]),
    (value) => { value.lessons[0].source_refs = ["invented"]; },
    (value) => { value.assessment.questions[0].lesson_keys = ["invented"]; },
    (value) => { value.assessment.questions[0].topic_ids = [addition]; },
    (value) => { value.assessment.questions[0].correct_key = "missing"; },
    (value) => { value.assessment.questions[0].explanation = ""; },
    (value) => { value.assessment.questions[0].options[1].key = "correct"; },
    (value) => { value.assessment.questions[1].options[0].text = "Possibly"; },
    (value) => { value.assessment.questions[1].source_refs = []; },
    (value) => { value.assessment.questions.pop(); },
  ];
  for (const edit of invalidEdits) {
    const result = simulatedDraft(input);
    edit(result);
    expect(() => validateGeneration(result, input)).toThrow();
  }
});
