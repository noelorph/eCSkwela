import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { AssessmentEditor, type AssessmentFields } from "../assessment-editor";

test("FR-ASSESS-01 restores the saved answer for a true/false question", () => {
  const fields: AssessmentFields = {
    title: "Testing basics",
    questions: [{
      id: "00000000-0000-4000-8000-000000000001",
      type: "true_false",
      prompt: "Can every bug be caught by a unit test?",
      options: [
        { id: "00000000-0000-4000-8000-000000000002", text: "True" },
        { id: "00000000-0000-4000-8000-000000000003", text: "False" },
      ],
      correct_option_id: "00000000-0000-4000-8000-000000000003",
      explanation: "Some bugs span multiple components.",
      topic_ids: [],
      lesson_ids: [],
    }],
    passing_percentage: "80",
    attempt_limit: "2",
    feedback: "immediate",
    assessment_required: "true",
  };

  const html = renderToStaticMarkup(
    <AssessmentEditor fields={fields} onSelect={() => {}} onChange={() => {}} topicalChoices={[]} lessonChoices={[]} />,
  );

  for (const name of ["Question authoring", "Question outline", "Answer key and feedback", "Assessment policies"]) {
    expect(html).toContain(name);
  }
  const outlineButton = html.match(/<button[^>]*aria-describedby="question-status-[^"]+"[^>]*>.*?<\/button>/)?.[0];
  expect(outlineButton).toContain("Can every bug be caught by a unit test?");
  expect(outlineButton).not.toContain("aria-label=");
  expect(outlineButton).not.toContain("Complete");
  expect(html).toMatch(/<\/button><span id="question-status-[^"]+"[^>]*>Complete<\/span>/);

  const answerSelect = html.match(/<select id="correct-option"[^>]*>.*?<\/select>/)?.[0];
  expect(answerSelect).toContain('selected="">False</option>');
});
