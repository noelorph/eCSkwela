"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type SubmitEvent } from "react";
import Link from "next/link";
import { navigateAssessment } from "../actions/navigate-attempt";
import { submitAssessment } from "../actions/submit-attempt";
import { CourseActionFeedback } from "@/src/features/courses/shared/components/course-action-form";
import { Feedback } from "@/src/components/ui/feedback";
import type { CourseActionState } from "@/src/features/courses/shared/types/action-state";
import { Button } from "@/src/components/ui/button";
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
  return <div className="phase-one-error-summary"><Feedback kind="error" focus>{state.message}</Feedback></div>;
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
  const [state, move, pending] = useActionState(moveAttempt, {});
  const blocked = pending || state.failure?.code === "STALE_REVISION";
  const selection = editedSelection ?? question.selected_option_id;
  const hasUnsavedAnswer = editedSelection !== null && editedSelection !== question.selected_option_id;

  function handleMove(event: SubmitEvent<HTMLFormElement>) {
    // A React form action resets the controls even when it returns a recoverable error.
    event.preventDefault();
    if (blocked) return;
    const form = new FormData(event.currentTarget, event.submitter);
    startTransition(() => move(form));
  }

  return (
    <>
      <StepHeading title={`Question ${number} of ${total}`} />
      <form onSubmit={handleMove} method="post" className={styles.form} aria-busy={pending}>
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
            <Button type="submit" name="destination" value={previous} disabled={blocked}>Previous</Button>
          )}
          {next && (
            <Button type="submit" name="destination" value={next} disabled={blocked} variant="primary">Next</Button>
          )}
          <Button type="submit" name="destination" value="review" disabled={blocked}
            variant={next ? "secondary" : "primary"}>Review answers</Button>
        </div>
        {!pending && (
          <>
            <NavigationFeedback state={state} />
            {state.destination && (
              <Button type="submit" name="destination" value={state.destination} className={styles.start}>Retry saving</Button>
            )}
          </>
        )}
      </form>
      {pending && <p role="status" className={text.meta}>Saving progress…</p>}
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
  const [submission, submit, submitting] = useActionState(submitAssessment, { status: "idle" });
  const pending = moving || submitting;
  const blocked = pending || state.failure?.code === "STALE_REVISION" ||
    (submission.status === "error" && submission.code === "STALE_REVISION");
  const unanswered = questions.filter((question) => !question.answered).length;

  return (
    <>
      <StepHeading title="Review answers" />
      <p className={text.meta}>{questions.length - unanswered} of {questions.length} questions answered.</p>
      <form action={move} aria-busy={moving} className={styles.form}>
        <input name="attempt_id" type="hidden" value={attemptId} />
        <input name="answer_revision" type="hidden" value={answerRevision} />
        <ol className={styles.review}>
          {questions.map((question, index) => (
            <li key={question.id}>
              <div className={styles.reviewItem}>
                <p>Question {index + 1}</p>
                <StatusChip tone={question.answered ? "success" : "warning"}>{question.answered ? "Answered" : "Unanswered"}</StatusChip>
              </div>
              <Button type="submit" name="destination" value={question.id} disabled={blocked}>Edit question {index + 1}</Button>
            </li>
          ))}
        </ol>
        {!pending && <NavigationFeedback state={state} />}
      </form>
      {pending && <p role="status" className={text.meta}>
        {submitting ? "Submitting answers…" : "Opening question…"}
      </p>}
      {unanswered > 0 && <p className={text.meta}>Answer every question before submitting.</p>}
      <form action={submit} aria-busy={submitting} className={styles.submit}>
        <input name="attempt_id" type="hidden" value={attemptId} />
        <input name="answer_revision" type="hidden" value={answerRevision} />
        <Button type="submit" variant="primary" pending={submitting} disabled={blocked || unanswered > 0}>Submit answers</Button>
        {!submitting && <CourseActionFeedback state={submission} />}
      </form>
    </>
  );
}
