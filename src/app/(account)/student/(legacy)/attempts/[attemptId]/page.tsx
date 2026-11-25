import Link from "next/link";
import { notFound } from "next/navigation";
import { AccessUnavailable } from "@/src/features/accounts/access/access-unavailable";
import { canRenderCoursePage } from "@/src/features/accounts/access/course-page-access";
import { PageTitle } from "@/src/components/ui/page-title";
import { readStudentAttempt } from "@/src/features/assessments/attempts/student-attempt.server";
import { describeAttempts, describeFeedback } from "@/src/features/assessments/assessment-policy";
import { AssessmentDate } from "@/src/features/assessments/attempts/assessment-history";
import { AttemptForm, AttemptReview } from "@/src/features/assessments/attempts/attempt-form";

export const metadata = { title: "Assessment attempt" };

export default async function Page({ params }: PageProps<"/student/attempts/[attemptId]">) {
  if (!await canRenderCoursePage("student")) return <AccessUnavailable />;
  const { attemptId } = await params;
  const result = await readStudentAttempt(attemptId);
  if (!result) notFound();
  const { attempt, assessment, feedback, questions, remaining_attempts, position, topics } = result;
  const coursePath = result.course_id ? `/student/courses/${result.course_id}` : null;
  const assessmentPath = coursePath ? `${coursePath}/learn#assessment-${assessment.id}` : "/student/diagnostic";
  const overview = { href: assessmentPath, label: coursePath ? "Back to assessment" : "Back to diagnostic" };
  const isDiagnostic = result.purpose === "diagnostic";

  if (!attempt.submitted_at) {
    const index = position === null ? 0 : questions.findIndex((question) => question.id === position);
    const question = questions[index];
    return (
      <>
        <h1>{isDiagnostic ? "Diagnostic" : assessment.title}</h1>
        <div className="grid min-w-0 max-w-[45rem] gap-4 rounded-2xl border border-slate-300 bg-white p-5 sm:p-8">
          {!result.can_continue || questions.length === 0 ? (
            <>
              <p className="phase-one-notice" data-tone="warning">
                {isDiagnostic
                  ? "This diagnostic attempt is currently unavailable."
                  : "Study is paused for this course. Your saved answers are kept."}
              </p>
              <Link href={coursePath ?? overview.href} className="justify-self-start" data-phase-one-action="primary">
                {coursePath ? "Back to course" : overview.label}
              </Link>
            </>
          ) : position === "review" ? (
            <>
              <AttemptReview key={`${attempt.id}:${result.answer_revision}`} attemptId={attempt.id}
                answerRevision={result.answer_revision} questions={questions.map(
                  ({ id, selected_option_id }) => ({ id, answered: selected_option_id !== null }),
                )} />
              <Link href={overview.href} className="phase-one-link justify-self-start">{overview.label}</Link>
            </>
          ) : question?.prompt ? (
            <AttemptForm key={`${question.id}:${result.answer_revision}`} attemptId={attempt.id} answerRevision={result.answer_revision}
              number={index + 1} total={questions.length}
              overview={overview} previous={questions[index - 1]?.id} next={questions[index + 1]?.id}
              question={{
                id: question.id, prompt: question.prompt, selected_option_id: question.selected_option_id,
                options: question.options.map(({ id, text }) => ({ id, text })),
              }} />
          ) : (
            <>
              <p className="phase-one-notice" data-tone="warning">The saved question could not be loaded.</p>
              <Link href={overview.href} className="phase-one-link justify-self-start">{overview.label}</Link>
            </>
          )}
        </div>
      </>
    );
  }

  return (
    <>
      <PageTitle>{isDiagnostic ? "Diagnostic result" : "Assessment result"}</PageTitle>
      <div className="grid min-w-0 max-w-[45rem] gap-5 rounded-2xl border border-slate-300 bg-white p-5 sm:p-8">
        <div className="grid gap-1">
          <h2 className="text-xl font-semibold">{assessment.title}</h2>
          <p className="text-sm text-slate-600">Attempt {attempt.attempt_number} · <AssessmentDate date={attempt.submitted_at} /></p>
        </div>
        {coursePath && (
          <p role="status" className="phase-one-notice" data-tone={attempt.passed ? "success" : "warning"}>
            {attempt.passed ? "Passed" : "Did not pass"}
          </p>
        )}
        <dl className="grid gap-3 sm:grid-cols-2 [&_dt]:text-sm [&_dt]:font-semibold">
          <div><dt>Score</dt><dd>{attempt.correct_count} of {attempt.question_count} correct</dd></div>
          {coursePath && (
            <div>
              <dt>Attempts remaining</dt>
              <dd>{describeAttempts(remaining_attempts)}</dd>
            </div>
          )}
        </dl>
        <div className="flex flex-wrap gap-2">
          {coursePath ? (
            <>
              {result.can_retry && <Link href={assessmentPath} data-phase-one-action="primary">Try again</Link>}
              <Link href={coursePath} data-phase-one-action={result.can_retry ? "secondary" : "primary"}>Back to course</Link>
            </>
          ) : (
            <>
              <Link href="/student" data-phase-one-action="primary">Back to dashboard</Link>
              <Link href="/student/diagnostic" data-phase-one-action="secondary">Diagnostic overview</Link>
            </>
          )}
        </div>
        {isDiagnostic && (
          <section aria-labelledby="topic-outcomes-heading" className="grid gap-3">
            <h2 id="topic-outcomes-heading" className="text-xl font-semibold">Topic outcomes</h2>
            {topics.length ? (
              <dl className="divide-y divide-slate-200 rounded-xl border border-slate-300 px-4">
                {topics.map((topic) => (
                  <div key={topic.topic_id} className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-3">
                    <dt className="font-semibold">{topic.name}</dt>
                    <dd>{topic.correct_count} of {topic.question_count} correct</dd>
                  </div>
                ))}
              </dl>
            ) : <p>Topic outcomes are unavailable for this attempt.</p>}
          </section>
        )}
        <section aria-labelledby="feedback-heading" className="grid gap-3">
          <h2 id="feedback-heading" className="text-xl font-semibold">Answer feedback</h2>
          {feedback.length ? (
            <ol className="grid gap-3">
              {feedback.map((item) => (
                <li key={item.question_id} className="grid gap-2 rounded-xl border border-slate-300 p-4">
                  <h3 className="font-semibold">{item.prompt}</h3>
                  <dl className="grid gap-2 [&_dt]:text-sm [&_dt]:font-semibold">
                    <div><dt>Your answer</dt><dd>{item.selected_option_text}</dd></div>
                    <div><dt>Correct answer</dt><dd>{item.correct_option_text}</dd></div>
                  </dl>
                  {item.explanation && <p>{item.explanation}</p>}
                </li>
              ))}
            </ol>
          ) : <p>{describeFeedback(assessment.policy?.feedback)}</p>}
        </section>
      </div>
    </>
  );
}
