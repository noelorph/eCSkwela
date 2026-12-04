import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Link } from "@/src/components/ui/navigation-link";
import { PATHS } from "@/src/config/paths";
import { AccessUnavailable } from "@/src/features/accounts/access/components/access-unavailable";
import { canRenderCoursePage } from "@/src/features/accounts/access/server/course-page-access.server";
import { readStudentAttempt } from "@/src/features/assessments/queries/get-student-attempt.server";
import { describeAttempts, describeFeedback } from "@/src/features/assessments/presentation/assessment-policy-labels";
import { AssessmentDate } from "@/src/features/assessments/components/assessment-history";
import { AttemptForm, AttemptReview } from "@/src/features/assessments/components/attempt-form";
import { ButtonLink } from "@/src/components/ui/button";
import { Icon } from "@/src/components/ui/icon";
import { Notice } from "@/src/components/ui/notice";
import { PageFallback } from "@/src/components/ui/page-fallback";
import { PageHeader } from "@/src/components/ui/page-header";
import { ProgressBar } from "@/src/components/ui/progress-bar";
import actions from "@/src/components/ui/actions.module.css";
import panel from "@/src/components/ui/panel.module.css";
import text from "@/src/components/ui/text.module.css";
import study from "@/src/features/learning/study/components/lesson-study.module.css";
import styles from "../../student-pages.module.css";

export const metadata = { title: "Assessment attempt" };

export default function Page({ params }: PageProps<"/student/attempts/[attemptId]">) {
  return (
    <Suspense fallback={<PageFallback status="Loading assessment attempt" />}>
      <Attempt params={params} />
    </Suspense>
  );
}

async function Attempt({ params }: Pick<PageProps<"/student/attempts/[attemptId]">, "params">) {
  if (!await canRenderCoursePage("student")) return <AccessUnavailable />;
  const { attemptId } = await params;
  const result = await readStudentAttempt(attemptId);
  if (!result) notFound();
  const { attempt, assessment, course_id: courseId, feedback, questions, remaining_attempts, position, topics } = result;
  if (attemptId !== attempt.id) redirect(PATHS.STUDENT.ATTEMPT(attempt.id));
  const coursePath = courseId ? PATHS.STUDENT.COURSE(courseId) : null;
  const assessmentPath = courseId ? `${PATHS.STUDENT.COURSE_LEARN(courseId)}#assessment-${assessment.id}` : PATHS.STUDENT.DIAGNOSTIC;
  const overview = { href: assessmentPath, label: coursePath ? "Back to assessment" : "Back to diagnostic" };
  const isDiagnostic = result.purpose === "diagnostic";

  if (!attempt.submitted_at) {
    const index = position === null ? 0 : questions.findIndex((question) => question.id === position);
    const question = questions[index];
    const answered = questions.filter(({ selected_option_id }) => selected_option_id !== null).length;
    return (
      <>
        {/* The step heading takes focus, so the page title is a plain h1 here. */}
        <div className={`${styles.courseLine} ${styles.attempt}`}>
          <h1 className={styles.courseTitle}>{isDiagnostic ? "Diagnostic" : assessment.title}</h1>
          {questions.length > 0 && (
            <div className={styles.group}>
              <div className={styles.progressHead}>
                <span className={text.meta}>Progress</span>
                <span className={styles.count}>{answered}/{questions.length}</span>
              </div>
              <ProgressBar value={answered} max={questions.length} label="Questions answered" />
            </div>
          )}
        </div>
        <section aria-label={isDiagnostic ? "Diagnostic attempt" : "Assessment attempt"} className={`${panel.panel} ${styles.attempt}`}>
          <div className={panel.panelBody}>
            {!result.can_continue || questions.length === 0 ? (
              <>
                <Notice tone="warning">
                  {isDiagnostic
                    ? "This diagnostic attempt is currently unavailable."
                    : "Study is paused for this course. Your saved answers are kept."}
                </Notice>
                <div className={actions.actions}>
                  <ButtonLink href={coursePath ?? overview.href} variant="primary">
                    {coursePath ? "Back to course" : overview.label}
                  </ButtonLink>
                </div>
              </>
            ) : position === "review" ? (
              <>
                <AttemptReview key={`${attempt.id}:${result.answer_revision}`} attemptId={attempt.id}
                  answerRevision={result.answer_revision} questions={questions.map(
                    ({ id, selected_option_id }) => ({ id, answered: selected_option_id !== null }),
                  )} />
                <Link href={overview.href} className={`${text.textLink} ${styles.back}`}>{overview.label}</Link>
              </>
            ) : question?.prompt ? (
              <AttemptForm key={`${question.id}:${result.answer_revision}`} attemptId={attempt.id} answerRevision={result.answer_revision}
                number={index + 1} total={questions.length}
                overview={overview} previous={questions[index - 1]?.id} next={questions[index + 1]?.id}
                question={{
                  id: question.id, prompt: question.prompt, selected_option_id: question.selected_option_id,
                  options: question.options.map(({ id, text: optionText }) => ({ id, text: optionText })),
                }} />
            ) : (
              <>
                <Notice tone="warning">The saved question could not be loaded.</Notice>
                <Link href={overview.href} className={`${text.textLink} ${styles.back}`}>{overview.label}</Link>
              </>
            )}
          </div>
        </section>
      </>
    );
  }

  return (
    <>
      <PageHeader title={isDiagnostic ? "Diagnostic result" : "Assessment result"} />
      <div className={styles.columns}>
        <section aria-labelledby="result-summary-heading" className={panel.panel}>
          <div className={panel.panelHeader}>
            <h2 id="result-summary-heading"><Icon name="diagnostic" />{assessment.title}</h2>
            <span className={text.label}>Attempt {attempt.attempt_number}</span>
          </div>
          <div className={panel.panelBody}>
            <p className={text.meta}>Submitted <AssessmentDate date={attempt.submitted_at} /></p>
            {coursePath && (
              <Notice role="status" tone={attempt.passed ? "success" : "warning"}>{attempt.passed ? "Passed" : "Did not pass"}</Notice>
            )}
            <dl className={study.facts}>
              <div>
                <dt>Score</dt>
                <dd>{attempt.correct_count} of {attempt.question_count} correct</dd>
              </div>
              {coursePath && (
                <div>
                  <dt>Attempts remaining</dt>
                  <dd>{describeAttempts(remaining_attempts)}</dd>
                </div>
              )}
            </dl>
            <ProgressBar value={attempt.correct_count ?? 0} max={attempt.question_count ?? 0} tone="success" />
            <div className={actions.actions}>
              {coursePath ? (
                <>
                  {result.can_retry && <ButtonLink href={assessmentPath} variant="primary">Try again</ButtonLink>}
                  <ButtonLink href={coursePath} variant={result.can_retry ? "secondary" : "primary"}>Back to course</ButtonLink>
                </>
              ) : (
                <>
                  <ButtonLink href={PATHS.STUDENT.HOME} variant="primary">Back to dashboard</ButtonLink>
                  <ButtonLink href={PATHS.STUDENT.DIAGNOSTIC}>Diagnostic overview</ButtonLink>
                </>
              )}
            </div>
          </div>
        </section>
        {isDiagnostic && (
          <section aria-labelledby="topic-outcomes-heading" className={panel.panel}>
            <div className={panel.panelHeader}>
              <h2 id="topic-outcomes-heading"><Icon name="layers" />Topic outcomes</h2>
            </div>
            <div className={panel.panelBody}>
              {topics.length ? (
                <dl className={styles.outcomes}>
                  {topics.map((topic) => (
                    <div key={topic.topic_id} className={styles.outcomeRow}>
                      <dt>{topic.name}</dt>
                      <dd>{topic.correct_count} of {topic.question_count} correct</dd>
                      <dd className={styles.outcomeBar}>
                        <ProgressBar value={topic.correct_count} max={topic.question_count} tone="success" />
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : <p className={text.meta}>Topic outcomes are unavailable for this attempt.</p>}
            </div>
          </section>
        )}
        <section aria-labelledby="feedback-heading" className={panel.panel}>
          <div className={panel.panelHeader}>
            <h2 id="feedback-heading"><Icon name="info" />Answer feedback</h2>
          </div>
          <div className={panel.panelBody}>
            {feedback.length ? (
              <ol className={styles.feedback}>
                {feedback.map((item) => (
                  <li key={item.question_id}>
                    <h3>{item.prompt}</h3>
                    <dl className={styles.answers}>
                      <div><dt>Your answer</dt><dd>{item.selected_option_text}</dd></div>
                      <div><dt>Correct answer</dt><dd>{item.correct_option_text}</dd></div>
                    </dl>
                    {item.explanation && <p>{item.explanation}</p>}
                  </li>
                ))}
              </ol>
            ) : <p className={text.meta}>{describeFeedback(assessment.policy?.feedback)}</p>}
          </div>
        </section>
      </div>
    </>
  );
}
