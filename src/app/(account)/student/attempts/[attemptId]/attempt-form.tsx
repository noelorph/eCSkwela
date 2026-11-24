"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type SubmitEvent } from "react";
import Link from "next/link";
import { navigateAssessment, submitAssessment } from "@/src/app/actions/course-learning";
import { CourseActionFeedback } from "@/src/components/courses/course-action-form";
import { Feedback } from "@/src/components/ui/feedback";
import type { CourseActionState } from "@/src/lib/courses/action-state";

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
  return <h2 ref={heading} tabIndex={-1} className="text-xl font-semibold">{title}</h2>;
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
      <form onSubmit={handleMove} method="post" className="grid gap-4" aria-busy={pending}>
        <input name="attempt_id" type="hidden" value={attemptId} />
        <input name="answer_revision" type="hidden" value={answerRevision} />
        {hasUnsavedAnswer && (
          <>
            <input name="question_id" type="hidden" value={question.id} />
            <input name="selected_option_id" type="hidden" value={editedSelection} />
          </>
        )}
        <fieldset disabled={blocked} className="grid min-w-0 gap-2">
          <legend className="mb-3 font-semibold">{question.prompt}</legend>
          {question.options.map((option) => (
            <label key={option.id}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-slate-300 p-3 has-checked:border-blue-700 has-checked:bg-blue-50">
              <input name="answer" type="radio" value={option.id} checked={selection === option.id}
                onChange={() => setEditedSelection(option.id === question.selected_option_id ? null : option.id)}
                className="size-4 shrink-0 accent-blue-700" />
              <span className="min-w-0">{option.text}</span>
            </label>
          ))}
        </fieldset>
        <div className="flex flex-wrap gap-2">
          {previous && (
            <button type="submit" name="destination" value={previous} disabled={blocked}
              data-phase-one-action="secondary">Previous</button>
          )}
          {next && (
            <button type="submit" name="destination" value={next} disabled={blocked}
              data-phase-one-action="primary">Next</button>
          )}
          <button type="submit" name="destination" value="review" disabled={blocked}
            data-phase-one-action={next ? "secondary" : "primary"}>Review answers</button>
        </div>
        {!pending && (
          <>
            <NavigationFeedback state={state} />
            {state.destination && (
              <button type="submit" name="destination" value={state.destination}
                className="justify-self-start" data-phase-one-action="secondary">Retry saving</button>
            )}
          </>
        )}
      </form>
      {pending && <p role="status" className="text-sm text-slate-600">Saving progress…</p>}
      {hasUnsavedAnswer ? (
        <p className="text-sm text-slate-600">Move to another question or review your answers to save this selection.</p>
      ) : (
        <Link href={overview.href} className="phase-one-link justify-self-start">{overview.label}</Link>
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
      <p>{questions.length - unanswered} of {questions.length} questions answered.</p>
      <form action={move} aria-busy={moving} className="grid gap-3">
        <input name="attempt_id" type="hidden" value={attemptId} />
        <input name="answer_revision" type="hidden" value={answerRevision} />
        <ol className="divide-y divide-slate-200 rounded-xl border border-slate-300 px-4">
          {questions.map((question, index) => (
            <li key={question.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
              <div>
                <p className="font-semibold">Question {index + 1}</p>
                <p className={question.answered ? "text-sm text-green-800" : "text-sm text-amber-900"}>
                  {question.answered ? "Answered" : "Unanswered"}
                </p>
              </div>
              <button type="submit" name="destination" value={question.id} disabled={blocked}
                data-phase-one-action="secondary">Edit question {index + 1}</button>
            </li>
          ))}
        </ol>
        {!pending && <NavigationFeedback state={state} />}
      </form>
      {pending && <p role="status" className="text-sm text-slate-600">
        {submitting ? "Submitting answers…" : "Opening question…"}
      </p>}
      {unanswered > 0 && <p className="text-sm text-slate-600">Answer every question before submitting.</p>}
      <form action={submit} aria-busy={submitting} className="grid justify-items-start gap-3">
        <input name="attempt_id" type="hidden" value={attemptId} />
        <input name="answer_revision" type="hidden" value={answerRevision} />
        <button type="submit" data-phase-one-action="primary" disabled={blocked || unanswered > 0}>Submit answers</button>
        {!submitting && <CourseActionFeedback state={submission} />}
      </form>
    </>
  );
}
