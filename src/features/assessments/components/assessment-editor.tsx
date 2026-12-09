import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { Field } from "@/src/components/ui/field";
import type { DraftQuestionInput } from "../schemas/assessment-draft.schema";
import type { readCourseDraft } from "@/src/features/courses/authoring/queries/get-course-draft.server";
import { EditorChoices, EditorSelect, moveItem } from "@/src/features/courses/authoring/components/editor-fields";
import { buttonClass } from "@/src/components/ui/button";
import text from "@/src/components/ui/text.module.css";
import layout from "@/src/features/courses/authoring/components/editor-layout.module.css";
import styles from "./assessment-editor.module.css";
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

function optionLetter(index: number): string {
  return index < 26 ? String.fromCharCode(65 + index) : String(index + 1);
}

function optionValue(index: number) {
  return [firstOption, secondOption][index] ?? `option-${index + 1}`;
}

export function AssessmentEditor({
  fields, selectedQuestionId, onSelect, onChange, onReorder, topicalChoices, lessonChoices, errors, questionTools, disabled = false,
}: {
  fields: AssessmentFields;
  selectedQuestionId?: string;
  onSelect: (id: string) => void;
  onReorder?: (id: string) => void;
  disabled?: boolean;
  onChange: (changes: Partial<AssessmentFields>) => void;
  topicalChoices: ReadonlyArray<{ id: string; name: string }>;
  lessonChoices: ReadonlyArray<{ id: string; name: string }>;
  errors?: Record<string, string>;
  questionTools?: (questionId: string) => ReactNode;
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
    <div className={styles.workspace}>
      <section aria-labelledby="question-authoring-heading" className={styles.card} tabIndex={0}>
        <div className={styles.cardHeading}>
          <h2 id="question-authoring-heading" className={layout.heading}>Question authoring</h2>
          <div className={`${styles.position} ${layout.summary}`}>
            <h3 id="question-editor-heading" tabIndex={-1}>Question {selectedIndex + 1}</h3>
            <span aria-hidden="true">/ {Math.max(1, questions.length)}</span>
          </div>
        </div>
        {question.id && questionTools?.(question.id)}
        <Field id="assessment-title" label="Assessment title" value={fields.title} error={errors?.title}
          onChange={(event) => onChange({ title: event.target.value })} />
        {errors?.questions && <p className={styles.warning}>{errors.questions}</p>}
        {missing.length > 0 && <p className={styles.warning}>Missing fields: {missing.join(", ")}.</p>}
        <EditorSelect id="question-type" label="Question type" value={question.type ?? ""}
          options={{ multiple_choice: "Multiple choice", true_false: "True/false" }} onChange={(value) => {
            const type = value === "multiple_choice" || value === "true_false" ? value : null;
            editQuestion((current) => type === current.type ? current : {
              ...current, type, options: answerOptions(type), correct_option_id: null,
            });
          }} />
        <div className={formClasses.field}>
          <label htmlFor="question-prompt">Question prompt</label>
          <textarea id="question-prompt" rows={3} value={question.prompt ?? ""}
            onChange={(event) => editQuestion((current) => ({ ...current, prompt: event.target.value }))} />
        </div>
        {!isTrueFalse && (
          <>
            <div className={styles.options}>
              <h3>Answer options</h3>
              {options.map((option, index) => (
                <div key={index} className={styles.optionRow}>
                  <span className={styles.optionLetter} aria-hidden="true">{optionLetter(index)}</span>
                  <div className={formClasses.field}>
                    <label className={styles.optionLabel} htmlFor={`question-option-${index + 1}`}>Option {index + 1}</label>
                    <input id={`question-option-${index + 1}`} value={option.text}
                      onChange={(event) => editQuestion((current) => ({
                        ...current, options: current.options.map((item, itemIndex) =>
                          index === itemIndex ? { ...item, text: event.target.value } : item),
                      }))} />
                  </div>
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
        <EditorChoices label="Topics" choices={topicalChoices} selected={question.topic_ids}
          empty="No topics are available." onChange={(topic_ids) => editQuestion((current) => ({ ...current, topic_ids }))} />
        <EditorChoices label="Lesson references" choices={lessonChoices} selected={question.lesson_ids}
          empty="Add a lesson to reference it in a question."
          onChange={(lesson_ids) => editQuestion((current) => ({ ...current, lesson_ids }))} />
        {question.id && <button type="button" className={`${text.textLink} justify-self-start`} onClick={removeQuestion}>Remove question</button>}
      </section>
      <div className={styles.companion}>
        <section id="question-outline" aria-labelledby="question-outline-heading" className={styles.card} tabIndex={0}>
          <div className={styles.cardHeading}>
            <h2 id="question-outline-heading" className={layout.heading}>Question outline</h2>
            <button type="button" className={buttonClass} data-variant="secondary" disabled={disabled} onClick={() => {
              const added = newQuestion();
              onChange({ questions: [...questions, added] });
              onSelect(added.id);
            }}>Add question</button>
          </div>
          <QuestionOutline questions={questions} selectedQuestionId={selectedQuestionId}
            disabled={disabled} onSelect={onSelect}
            onReorder={(id, ordered) => {
              onReorder?.(id);
              onChange({ questions: ordered });
            }} />
        </section>
        <section aria-labelledby="answer-key-heading" className={styles.card} tabIndex={0}>
          <h2 id="answer-key-heading" className={`${styles.cardHeading} ${layout.heading}`}>Answer key and feedback</h2>
          <EditorSelect id="correct-option" label="Correct option" value={correctIndex < 0 ? "" : optionValue(correctIndex)}
            onChange={(value) => editQuestion((current) => ({
              ...current, correct_option_id: current.options.find((_, index) => optionValue(index) === value)?.id ?? null,
            }))}
            options={Object.fromEntries(options.map(({ text }, index) => [
              optionValue(index), isTrueFalse ? text : text.trim() ? `${optionLetter(index)}. ${text}` : `Option ${index + 1}`,
            ]))} />
          <div className={formClasses.field}>
            <label htmlFor="question-explanation">Explanation</label>
            <textarea id="question-explanation" rows={3} value={question.explanation ?? ""}
              onChange={(event) => editQuestion((current) => ({ ...current, explanation: event.target.value }))} />
          </div>
        </section>
        <section aria-labelledby="assessment-policies" className={styles.card} tabIndex={0}>
          <h2 id="assessment-policies" tabIndex={-1} className={`${styles.cardHeading} ${layout.heading}`}>Assessment policies</h2>
        <div className={styles.policyFields}>
          <Field id="passing-percentage" label="Passing percentage" inputMode="decimal"
            error={errors?.passing_percentage} value={fields.passing_percentage}
            onChange={(event) => onChange({ passing_percentage: event.target.value })} />
          <Field id="attempt-limit" label="Attempt limit" value={fields.attempt_limit} error={errors?.attempt_limit}
            hint="Enter a whole number or unlimited." onChange={(event) => onChange({ attempt_limit: event.target.value })} />
          <EditorSelect id="feedback-timing" label="Feedback timing" value={fields.feedback} error={errors?.feedback}
            onChange={(feedback) => onChange({ feedback })}
            hint={fields.attempt_limit === "unlimited" && fields.feedback === "after_attempt_limit"
              ? "Choose a different feedback rule for unlimited attempts." : undefined}
            options={{ immediate: "Immediately after submission", after_attempt_limit: "After the attempt limit", never: "Do not release answers" }} />
          <EditorSelect id="assessment-required" label="Required or optional" value={fields.assessment_required} error={errors?.assessment_required}
            onChange={(assessment_required) => onChange({ assessment_required })} options={requiredOptions} />
        </div>
        </section>
      </div>
    </div>
  );
}

function QuestionOutline({ questions, selectedQuestionId, onSelect, onReorder, disabled }: {
  questions: readonly DraftQuestionInput[];
  selectedQuestionId?: string;
  onSelect: (id: string) => void;
  onReorder: (id: string, questions: DraftQuestionInput[]) => void;
  disabled: boolean;
}) {
  const selectedIndex = Math.max(0, questions.findIndex(({ id }) => id === selectedQuestionId));

  function move(questionId: string, index: number, direction: -1 | 1) {
    const target = index + direction;
    flushSync(() => onReorder(questionId, moveItem(questions, index, direction)));
    const nextDirection = target === 0 ? 1 : target === questions.length - 1 ? -1 : direction;
    document.getElementById(`question-move-${questionId}-${nextDirection}`)?.focus();
  }

  return (
    <>
      {questions.length === 0 ? <p className={layout.summary}>No questions yet.</p> : (
        <ol className={layout.rows}>
          {questions.map((item, index) => {
            const selected = index === selectedIndex;
            const incomplete = questionMissingFields(item).length > 0;
            return (
              <li key={item.id} className={`${layout.row} ${selected ? layout.selected : ""}`}>
                <button type="button" aria-current={selected ? "true" : undefined}
                  aria-describedby={`question-status-${item.id}`}
                  className={layout.rowControl} disabled={disabled} onClick={() => onSelect(item.id)}>
                  <span className={layout.position}>{index + 1}.</span>
                  <span>{item.prompt?.trim() || `Question ${index + 1}`}</span>
                </button>
                <span id={`question-status-${item.id}`}
                  className={`${styles.outlineStatus} ${incomplete ? styles.warning : styles.complete}`}>
                  {incomplete ? "Missing fields" : "Complete"}
                </span>
                {selected && questions.length > 1 && (
                  <div className={styles.outlineActions}>
                    <button id={`question-move-${item.id}--1`} type="button" className={buttonClass} data-variant="secondary"
                      aria-label={`Move up: Question ${index + 1}`} disabled={disabled || index === 0}
                      onClick={() => move(item.id, index, -1)}>Move up</button>
                    <button id={`question-move-${item.id}-1`} type="button" className={buttonClass} data-variant="secondary"
                      aria-label={`Move down: Question ${index + 1}`} disabled={disabled || index === questions.length - 1}
                      onClick={() => move(item.id, index, 1)}>Move down</button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
