"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type SubmitEvent } from "react";
import { Link } from "@/src/components/ui/navigation-link";
import { navigateAssessment } from "../actions/navigate-attempt";
import { submitAssessment } from "../actions/submit-attempt";
import { CourseActionFeedback } from "@/src/features/courses/shared/components/course-action-form";
import { ActionToast, useToast } from "@/src/components/ui/toast";
import type { CourseActionState } from "@/src/features/courses/shared/types/action-state";
import { Button } from "@/src/components/ui/button";
import { SubmitButton } from "@/src/components/ui/submit-button";
import { StatusChip } from "@/src/components/ui/status-chip";
import actions from "@/src/components/ui/actions.module.css";
import text from "@/src/components/ui/text.module.css";
import styles from "./attempt-form.module.css";

type NavigationState = {
  failure?: Extract<CourseActionState, { status: "error" }>;
  message?: string;
  destination?: string;
};

async function moveAttempt(_previous: NavigationState, form: FormData): Promise<NavigationState> {
  const value = form.get("destination");
  const destination = typeof value === "string" ? value : undefined;
  try {
    const state = await navigateAssessment({ status: "idle" }, form);
    if (state.status !== "error") return {};
    return { failure: state, destination: state.code === "STALE_REVISION" ? undefined : destination };
  } catch {
    return { message: "Your progress could not be confirmed. Try saving again.", destination };
  }
}

function NavigationFeedback({ state }: { state: NavigationState }) {
  if (state.failure) return <CourseActionFeedback state={state.failure} />;
  if (!state.message) return null;
  return <ActionToast result={state} message={state.message} tone="error" />;
}

function StepHeading({ title }: { title: string }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  return <h2 ref={heading} tabIndex={-1} className={styles.step}>{title}</h2>;
}

type Question = {
  id: string;
  prompt: string;
  options: ReadonlyArray<{ id: string; text: string }>;
  selected_option_id: string | null;
};

export function AttemptForm({ attemptId, answerRevision, question, number, total, previous, next, overview }: {
  attemptId: string;
  answerRevision: number;
  question: Question;
  number: number;
  total: number;
  previous: string | undefined;
  next: string | undefined;
  overview: { href: string; label: string };
}) {
  const [editedSelection, setEditedSelection] = useState<string | null>(null);
  const [submittedButton, setSubmittedButton] = useState<string | null>(null);
  const [state, move, pending] = useActionState(moveAttempt, {});
  const blocked = pending || state.failure?.code === "STALE_REVISION";
  const selection = editedSelection ?? question.selected_option_id;
  const hasUnsavedAnswer = editedSelection !== null && editedSelection !== question.selected_option_id;

  function handleMove(event: SubmitEvent<HTMLFormElement>) {
    // A React form action resets the controls even when it returns a recoverable error.
    event.preventDefault();
    if (blocked) return;
    const form = new FormData(event.currentTarget, event.submitter);
    setSubmittedButton(event.submitter?.getAttribute("data-attempt-action") ?? null);
    startTransition(() => move(form));
  }

  return (
    <>
      <StepHeading title={`Question ${number} of ${total}`} />
      <form onSubmit={handleMove} method="post" className={styles.form}>
        <input name="attempt_id" type="hidden" value={attemptId} />
        <input name="answer_revision" type="hidden" value={answerRevision} />
        {hasUnsavedAnswer && (
          <>
            <input name="question_id" type="hidden" value={question.id} />
            <input name="selected_option_id" type="hidden" value={editedSelection} />
          </>
        )}
        <fieldset disabled={blocked} className={styles.choices}>
          <legend className={styles.prompt}>{question.prompt}</legend>
          {question.options.map((option) => (
            <label key={option.id} className={styles.choice}>
              <input name="answer" type="radio" value={option.id} checked={selection === option.id}
                onChange={() => setEditedSelection(option.id === question.selected_option_id ? null : option.id)} />
              <span className="min-w-0">{option.text}</span>
            </label>
          ))}
        </fieldset>
        <div className={actions.actions}>
          {previous && (
            <Button type="submit" name="destination" value={previous} data-attempt-action="previous" disabled={blocked}
              pending={pending && submittedButton === "previous"} pendingMessage="Saving progress">Previous</Button>
          )}
          {next && (
            <Button type="submit" name="destination" value={next} data-attempt-action="next" disabled={blocked} variant="primary"
              pending={pending && submittedButton === "next"} pendingMessage="Saving progress">Next</Button>
          )}
          <Button type="submit" name="destination" value="review" data-attempt-action="review" disabled={blocked}
            pending={pending && submittedButton === "review"} pendingMessage="Saving progress"
            variant={next ? "secondary" : "primary"}>Review answers</Button>
        </div>
        {!pending && <NavigationFeedback state={state} />}
        {state.destination && (!pending || submittedButton === "retry") && (
          <Button type="submit" name="destination" value={state.destination} data-attempt-action="retry" className={styles.start}
            pending={pending} pendingMessage="Saving progress">Retry saving</Button>
        )}
      </form>
      {hasUnsavedAnswer ? (
        <p className={text.meta}>Move to another question or review your answers to save this selection.</p>
      ) : (
        <Link href={overview.href} className={`${text.textLink} ${styles.start}`}>{overview.label}</Link>
      )}
    </>
  );
}

export function AttemptReview({ attemptId, answerRevision, questions }: {
  attemptId: string;
  answerRevision: number;
  questions: ReadonlyArray<{ id: string; answered: boolean }>;
}) {
  const [state, move, moving] = useActionState(moveAttempt, {});
  const showToast = useToast();
  const [submission, submit, submitting] = useActionState(async (previous: CourseActionState, form: FormData): Promise<CourseActionState> => {
    const result = await submitAssessment(previous, form);
    if (result.status !== "success") return result;
    showToast(result.message, "success");
    return { status: "idle" };
  }, { status: "idle" });
  const pending = moving || submitting;
  const blocked = pending || state.failure?.code === "STALE_REVISION" ||
    (submission.status === "error" && submission.code === "STALE_REVISION");
  const unanswered = questions.filter((question) => !question.answered).length;

  return (
    <>
      <StepHeading title="Review answers" />
      <p className={text.meta}>{questions.length - unanswered} of {questions.length} questions answered.</p>
      <form action={move} className={styles.form}>
        <input name="attempt_id" type="hidden" value={attemptId} />
        <input name="answer_revision" type="hidden" value={answerRevision} />
        <ol className={styles.review}>
          {questions.map((question, index) => (
            <li key={question.id}>
              <div className={styles.reviewItem}>
                <p>Question {index + 1}</p>
                <StatusChip tone={question.answered ? "success" : "warning"}>{question.answered ? "Answered" : "Unanswered"}</StatusChip>
              </div>
              <SubmitButton name="destination" value={question.id} disabled={blocked}
                pendingMessage={`Opening question ${index + 1}`}>Edit question {index + 1}</SubmitButton>
            </li>
          ))}
        </ol>
        {!pending && <NavigationFeedback state={state} />}
      </form>
      {unanswered > 0 && <p className={text.meta}>Answer every question before submitting.</p>}
      <form action={submit} className={styles.submit}>
        <input name="attempt_id" type="hidden" value={attemptId} />
        <input name="answer_revision" type="hidden" value={answerRevision} />
        <Button type="submit" variant="primary" pending={submitting} pendingMessage="Submitting answers"
          disabled={blocked || unanswered > 0}>Submit answers</Button>
        {!submitting && <CourseActionFeedback state={submission} />}
      </form>
    </>
  );
}
