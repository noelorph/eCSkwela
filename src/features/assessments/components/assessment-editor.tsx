import { Field } from "@/src/components/ui/field";
import type { DraftQuestionInput } from "../schemas/assessment-draft.schema";
import type { readCourseDraft } from "@/src/features/courses/authoring/queries/get-course-draft.server";
import { EditorChoices, EditorSelect, moveItem } from "@/src/features/courses/authoring/components/editor-fields";
import { buttonClass } from "@/src/components/ui/button";
import text from "@/src/components/ui/text.module.css";
import { formClasses } from "@/src/components/ui/field";

export interface AssessmentFields {
  title: string;
  questions: DraftQuestionInput[];
  passing_percentage: string;
  attempt_limit: string;
  feedback: string;
  assessment_required: string;
}

export function savedAssessmentFields(assessment: NonNullable<Awaited<ReturnType<typeof readCourseDraft>>>["assessments"][number]): AssessmentFields {
  return {
    title: assessment.title ?? "",
    questions: assessment.questions,
    passing_percentage: assessment.policy?.passing_percentage ?? "",
    attempt_limit: String(assessment.policy?.attempt_limit ?? ""),
    feedback: assessment.policy?.feedback ?? "",
    assessment_required: assessment.required_for_completion == null ? "" : String(assessment.required_for_completion),
  };
}

const firstOption = "one";
const secondOption = "two";
const requiredOptions = { true: "Required", false: "Optional" };

export function questionLabel(question: Pick<DraftQuestionInput, "prompt">, index: number): string {
  const prompt = question.prompt?.trim();
  return prompt ? `Question ${index + 1}: ${prompt}` : `Question ${index + 1}`;
}

export function questionMissingFields(question: DraftQuestionInput): string[] {
  const missing: string[] = [];
  if (!question.type) missing.push("question type");
  if (!question.prompt?.trim()) missing.push("question prompt");
  if (question.type === "true_false") {
    const optionTexts = question.options.map(({ text }) => text.trim().toLowerCase());
    if (optionTexts.length !== 2 || !optionTexts.includes("true") || !optionTexts.includes("false")) {
      missing.push("True and False options");
    }
  } else {
    if (question.options.length < 2) missing.push("at least two options");
    for (const [index, { text }] of question.options.entries()) {
      if (!text.trim()) missing.push(`option ${index + 1} text`);
    }
  }
  if (!question.options.some(({ id }) => id === question.correct_option_id)) missing.push("correct option");
  return missing;
}

export function assessmentPolicyReady(fields: AssessmentFields): boolean {
  return Boolean(fields.passing_percentage.trim() && fields.attempt_limit.trim() && fields.feedback &&
    fields.assessment_required && !(fields.attempt_limit === "unlimited" && fields.feedback === "after_attempt_limit"));
}

function answerOptions(type: DraftQuestionInput["type"]) {
  const texts = type === "true_false" ? ["True", "False"] : ["", ""];
  return texts.map((text) => ({ id: crypto.randomUUID(), text }));
}

function newQuestion(): DraftQuestionInput {
  return {
    id: crypto.randomUUID(), type: "multiple_choice", prompt: "", options: answerOptions("multiple_choice"),
    correct_option_id: null, explanation: "", topic_ids: [], lesson_ids: [],
  };
}

const blankQuestion: DraftQuestionInput = {
  id: "", type: "multiple_choice", prompt: "", options: [{ id: firstOption, text: "" }, { id: secondOption, text: "" }],
  correct_option_id: null, explanation: "", topic_ids: [], lesson_ids: [],
};

function optionValue(index: number) {
  return [firstOption, secondOption][index] ?? `option-${index + 1}`;
}

export function AssessmentEditor({
  fields, selectedQuestionId, onSelect, onChange, topicalChoices, lessonChoices, errors,
}: {
  fields: AssessmentFields;
  selectedQuestionId?: string;
  onSelect: (id: string) => void;
  onChange: (changes: Partial<AssessmentFields>) => void;
  topicalChoices: ReadonlyArray<{ id: string; name: string }>;
  lessonChoices: ReadonlyArray<{ id: string; name: string }>;
  errors?: Record<string, string>;
}) {
  const { questions } = fields;
  const selectedIndex = Math.max(0, questions.findIndex(({ id }) => id === selectedQuestionId));
  const question = questions[selectedIndex] ?? blankQuestion;
  const options = question.options;
  const correctIndex = options.findIndex(({ id }) => id === question.correct_option_id);
  const missing = questionMissingFields(question);
  const isTrueFalse = question.type === "true_false";

  function editQuestion(edit: (current: DraftQuestionInput) => DraftQuestionInput) {
    const updated = edit(question.id ? question : newQuestion());
    onChange({
      questions: question.id
        ? questions.map((item) => item.id === question.id ? updated : item)
        : [updated],
    });
  }

  function removeQuestion() {
    const remaining = questions.filter(({ id }) => id !== question.id);
    onChange({ questions: remaining });
    onSelect(remaining[Math.max(0, selectedIndex - 1)]?.id ?? "");
  }

  return (
    <>
      <Field id="assessment-title" label="Assessment title" value={fields.title} error={errors?.title}
        onChange={(event) => onChange({ title: event.target.value })} />
      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(14rem,1fr)_minmax(0,2fr)]">
        <section aria-labelledby="question-outline-heading" className="grid min-w-0 gap-2">
          <h2 id="question-outline-heading" className="text-xl font-semibold">Question outline</h2>
          <ol className="divide-y divide-border rounded-xl border border-border-strong">
            {(questions.length ? questions : [blankQuestion]).map((item, index) => {
              const incomplete = questionMissingFields(item).length > 0;
              return (
                <li key={item.id} className="grid min-w-0 gap-1 p-3">
                  <button type="button" aria-current={index === selectedIndex ? "true" : undefined}
                    className={`${text.textLink} justify-self-start text-start [overflow-wrap:anywhere]`}
                    onClick={() => onSelect(item.id)}>{questionLabel(item, index)}</button>
                  <span className={incomplete ? "text-sm text-warning" : "text-sm text-success"}>
                    {incomplete ? "Missing fields" : "Complete"}
                  </span>
                  {questions.length > 1 && (
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={buttonClass} data-variant="secondary" aria-label={`Move up: Question ${index + 1}`}
                        disabled={index === 0} onClick={() => {
                          onChange({ questions: moveItem(questions, index, -1) });
                          onSelect(item.id);
                        }}>Move up</button>
                      <button type="button" className={buttonClass} data-variant="secondary" aria-label={`Move down: Question ${index + 1}`}
                        disabled={index === questions.length - 1} onClick={() => {
                          onChange({ questions: moveItem(questions, index, 1) });
                          onSelect(item.id);
                        }}>Move down</button>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          <button type="button" className={`${buttonClass} justify-self-start`} data-variant="secondary" onClick={() => {
            const added = newQuestion();
            onChange({ questions: [...questions, added] });
            onSelect(added.id);
          }}>Add question</button>
        </section>
        <section aria-labelledby="question-editor-heading" className="grid min-w-0 gap-3 rounded-xl border border-border-strong p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="question-editor-heading" tabIndex={-1} className="text-xl font-semibold">Question {selectedIndex + 1}</h2>
            {question.id && <button type="button" className={buttonClass} data-variant="secondary" onClick={removeQuestion}>Remove question</button>}
          </div>
          {missing.length > 0 && <p className="text-sm text-warning">Missing fields: {missing.join(", ")}.</p>}
          <EditorSelect id="question-type" label="Question type" value={question.type ?? ""}
            options={{ multiple_choice: "Multiple choice", true_false: "True/false" }} onChange={(value) => {
              const type = value === "multiple_choice" || value === "true_false" ? value : null;
              editQuestion((current) => type === current.type ? current : {
                ...current, type, options: answerOptions(type), correct_option_id: null,
              });
            }} />
          <Field id="question-prompt" label="Question prompt" value={question.prompt ?? ""}
            onChange={(event) => editQuestion((current) => ({ ...current, prompt: event.target.value }))} />
          {!isTrueFalse && (
            <>
              <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                {options.map((option, index) => (
                  <div key={index} className="grid min-w-0 content-start gap-1">
                    <Field id={`question-option-${index + 1}`} label={`Option ${index + 1}`} value={option.text}
                      onChange={(event) => editQuestion((current) => ({
                        ...current, options: current.options.map((item, itemIndex) =>
                          index === itemIndex ? { ...item, text: event.target.value } : item),
                      }))} />
                    {options.length > 2 && (
                      <button type="button" className={`${text.textLink} justify-self-start`}
                        onClick={() => editQuestion((current) => ({
                          ...current, options: current.options.filter(({ id }) => id !== option.id),
                          correct_option_id: current.correct_option_id === option.id ? null : current.correct_option_id,
                        }))}>Remove option {index + 1}</button>
                    )}
                  </div>
                ))}
              </div>
              <button type="button" className={`${text.textLink} justify-self-start`} onClick={() => editQuestion((current) => ({
                ...current, options: [...current.options, { id: crypto.randomUUID(), text: "" }],
              }))}>Add option</button>
            </>
          )}
          <fieldset className="grid min-w-0 gap-3">
            <legend className="font-semibold">Answer key and feedback</legend>
            <EditorSelect id="correct-option" label="Correct option" value={correctIndex < 0 ? "" : optionValue(correctIndex)}
              onChange={(value) => editQuestion((current) => ({
                ...current, correct_option_id: current.options.find((_, index) => optionValue(index) === value)?.id ?? null,
              }))}
              options={Object.fromEntries(options.map(({ text }, index) => [
                optionValue(index), isTrueFalse ? text : `Option ${index + 1}`,
              ]))} />
            <div className={formClasses.field}>
              <label htmlFor="question-explanation">Explanation</label>
              <textarea id="question-explanation" rows={3} value={question.explanation ?? ""}
                onChange={(event) => editQuestion((current) => ({ ...current, explanation: event.target.value }))} />
            </div>
          </fieldset>
          <EditorChoices label="Topics" choices={topicalChoices} selected={question.topic_ids}
            empty="No topics are available." onChange={(topic_ids) => editQuestion((current) => ({ ...current, topic_ids }))} />
          <EditorChoices label="Lesson references" choices={lessonChoices} selected={question.lesson_ids}
            empty="Save a lesson to reference it in a question."
            onChange={(lesson_ids) => editQuestion((current) => ({ ...current, lesson_ids }))} />
        </section>
      </div>
      <fieldset className="grid min-w-0 gap-3">
        <legend id="assessment-policies" tabIndex={-1} className="mb-2 text-xl font-semibold">Assessment policies</legend>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <Field id="passing-percentage" label="Passing percentage" inputMode="decimal"
            error={errors?.passing_percentage} value={fields.passing_percentage}
            onChange={(event) => onChange({ passing_percentage: event.target.value })} />
          <Field id="attempt-limit" label="Attempt limit" value={fields.attempt_limit} error={errors?.attempt_limit}
            hint="Enter a whole number or unlimited." onChange={(event) => onChange({ attempt_limit: event.target.value })} />
          <EditorSelect id="feedback-timing" label="Feedback timing" value={fields.feedback}
            onChange={(feedback) => onChange({ feedback })}
            hint={fields.attempt_limit === "unlimited" && fields.feedback === "after_attempt_limit"
              ? "Choose a different feedback rule for unlimited attempts." : undefined}
            options={{ immediate: "Immediately after submission", after_attempt_limit: "After the attempt limit", never: "Do not release answers" }} />
          <EditorSelect id="assessment-required" label="Required or optional" value={fields.assessment_required}
            onChange={(assessment_required) => onChange({ assessment_required })} options={requiredOptions} />
        </div>
      </fieldset>
    </>
  );
}
