import { Suspense } from "react";
import { PATHS } from "@/src/config/paths";
import { startDiagnostic } from "@/src/features/assessments/actions/start-diagnostic";
import { CourseActionForm } from "@/src/features/courses/shared/components/course-action-form";
import { AccessUnavailable } from "@/src/features/accounts/access/components/access-unavailable";
import { canRenderCoursePage } from "@/src/features/accounts/access/server/course-page-access.server";
import { readStudentDiagnostic } from "@/src/features/assessments/queries/get-student-diagnostic.server";
import { diagnosticNextAction } from "@/src/features/assessments/presentation/diagnostic-next-action";
import { AssessmentDate, AssessmentHistory } from "@/src/features/assessments/components/assessment-history";
import { ButtonLink } from "@/src/components/ui/button";
import { Icon } from "@/src/components/ui/icon";
import { PageFallback } from "@/src/components/ui/page-fallback";
import { PageHeader } from "@/src/components/ui/page-header";
import { ProgressBar } from "@/src/components/ui/progress-bar";
import actions from "@/src/components/ui/actions.module.css";
import panel from "@/src/components/ui/panel.module.css";
import text from "@/src/components/ui/text.module.css";
import study from "@/src/features/learning/study/components/lesson-study.module.css";
import styles from "../student-pages.module.css";

export const metadata = { title: "Diagnostic" };

export default function Page() {
  return (
    <Suspense fallback={<PageFallback status="Checking account access…" />}>
      <Diagnostic />
    </Suspense>
  );
}

async function Diagnostic() {
  if (!await canRenderCoursePage("student")) return <AccessUnavailable />;
  const diagnostic = await readStudentDiagnostic();
  const { version, completed } = diagnostic;
  const [latest, ...earlier] = completed;
  const next = diagnosticNextAction(diagnostic);

  const nextAction = next && (next.kind === "resume" ? (
    <ButtonLink href={PATHS.STUDENT.ATTEMPT(next.attemptId)} variant={next.variant}>{next.label}</ButtonLink>
  ) : version && (
    <CourseActionForm action={startDiagnostic} fields={{ version_id: version.id }} variant={next.variant} showSpinner
      label={next.label} pendingLabel="Starting diagnostic…" />
  ));

  return (
    <>
      <PageHeader title="Diagnostic"
        description="Checks your computer science foundations. Required before a personalised path." />
      <div className={styles.columns}>
        {latest && (
          <section aria-labelledby="latest-result-heading" className={panel.panel}>
            <div className={panel.panelHeader}>
              <h2 id="latest-result-heading"><Icon name="check" />Latest result</h2>
              <span className={text.label}>Attempt {latest.attempt_number}</span>
            </div>
            <div className={panel.panelBody}>
              <div className={styles.group}>
                <p className={styles.score}>{latest.correct_count} of {latest.question_count} correct</p>
                <ProgressBar value={latest.correct_count ?? 0} max={latest.question_count ?? 0} tone="success" />
                {latest.submitted_at && <p className={text.meta}>Submitted <AssessmentDate date={latest.submitted_at} /></p>}
              </div>
              <div className={actions.actions}>
                <ButtonLink href={PATHS.STUDENT.ATTEMPT(latest.id)} variant="primary">View latest result</ButtonLink>
                {nextAction}
              </div>
            </div>
          </section>
        )}
        {!version ? (
          <section aria-labelledby="diagnostic-unavailable-heading" className={panel.panel}>
            <div className={panel.panelHeader}>
              <h2 id="diagnostic-unavailable-heading"><Icon name="info" />Unavailable</h2>
            </div>
            <div className={panel.panelBody}>
              <p className={text.meta}>New diagnostic attempts are currently unavailable. You can still browse courses, enroll, and study at any time.</p>
              {!latest && nextAction && <div className={actions.actions}>{nextAction}</div>}
            </div>
          </section>
        ) : (
          <section aria-labelledby="diagnostic-content-heading" className={panel.panel}>
            <div className={panel.panelHeader}>
              <h2 id="diagnostic-content-heading"><Icon name="diagnostic" />Computer science foundations</h2>
                          </div>
            <div className={panel.panelBody}>
              <div className={styles.group}>
                <p>Your results help eCSkwela recommend a learning path based on the foundations you know and the topics you can work on next.</p>
                <p className={text.meta}>You can browse courses, enroll, and study at any time.</p>
              </div>
              <dl className={study.facts}>
                <div><dt>Questions</dt><dd>{version.question_count}</dd></div>
              </dl>
              <div className={styles.group}>
                <h3 className={styles.subheading}>Topics covered</h3>
                <ul className={styles.topics}>
                  {version.topics.map((topic) => <li key={topic.topic_id}>{topic.name}</li>)}
                </ul>
              </div>
              {!latest && nextAction && <div className={actions.actions}>{nextAction}</div>}
            </div>
          </section>
        )}
      </div>
      {earlier.length > 0 && (
        <section aria-labelledby="earlier-attempts-heading" className={panel.panel}>
          <div className={panel.panelHeader}>
            <h2 id="earlier-attempts-heading"><Icon name="layers" />Earlier attempts</h2>
            <span className={text.label}>{earlier.length}</span>
          </div>
          <div className={panel.panelBody}>
            <AssessmentHistory attempts={earlier} />
          </div>
        </section>
      )}
      <div className={actions.actions}>
        <ButtonLink href={PATHS.STUDENT.HOME} variant={version ? "secondary" : "primary"}>
          <Icon name="arrow-left" size={16} />Back to dashboard
        </ButtonLink>
      </div>
    </>
  );
}
