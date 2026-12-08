import { Link } from "@/src/components/ui/navigation-link";
import { PATHS } from "@/src/config/paths";
import { Icon } from "@/src/components/ui/icon";
import panel from "@/src/components/ui/panel.module.css";
import text from "@/src/components/ui/text.module.css";
import actions from "@/src/components/ui/actions.module.css";
import { AssessmentDate } from "@/src/features/assessments/components/assessment-history";
import type { HomeDiagnostic } from "./home-metrics";
import { diagnosticNextAction } from "@/src/features/assessments/presentation/diagnostic-next-action";
import { ProgressBar } from "@/src/components/ui/progress-bar";
import { StatusChip } from "@/src/components/ui/status-chip";
import { PERSONALISATION_SECTION_ID } from "@/src/features/accounts/profile/personalisation-section-id";
import styles from "./student-home.module.css";

// Home links to the diagnostic page instead of starting an attempt here: Next keeps Home mounted
// (hidden) after navigation, and a second "Start diagnostic" button would compete with the page's own.
function DiagnosticAction({ diagnostic }: { diagnostic: HomeDiagnostic }) {
  const next = diagnosticNextAction(diagnostic);
  if (!next) return null;
  const href = next.kind === "resume" ? PATHS.STUDENT.ATTEMPT(next.attemptId) : PATHS.STUDENT.DIAGNOSTIC;
  return <Link href={href} data-phase-one-action={next.variant}>{next.label}</Link>;
}

function DiagnosticStatus({ diagnostic }: { diagnostic: HomeDiagnostic }) {
  if (diagnostic.completed.length > 0) return <StatusChip tone="success">Completed</StatusChip>;
  if (diagnostic.inProgress) return <StatusChip tone="progress">In progress</StatusChip>;
  if (diagnostic.version) return <StatusChip tone="progress">Start here</StatusChip>;
  return <StatusChip>Unavailable</StatusChip>;
}

export function PathPanel({ diagnostic }: { diagnostic: HomeDiagnostic }) {
  const [latest] = diagnostic.completed;

  return (
    <section aria-labelledby="path-heading" className={panel.panel}>
      <div className={panel.panelHeader}>
        <h2 id="path-heading"><Icon name="path" />Your path</h2>
        <span className={text.label}>Specialisation</span>
      </div>
      <div className={panel.panelBody}>
        <ol className={styles.steps}>
          <li className={styles.step} data-state={latest ? "done" : "current"}>
            <span className={styles.stepMarker} aria-hidden="true">{latest ? <Icon name="check" size={16} /> : "1"}</span>
            <div className={styles.stepBody}>
              <div className={styles.stepHead}>
                {/* One visible "Diagnostic" link per width: the sidebar has it on wide screens,
                    this title has it on phones, where the sidebar is collapsed. */}
                <h3>
                  <Link href={PATHS.STUDENT.DIAGNOSTIC} className={styles.phoneOnly}>Diagnostic</Link>
                  <span className={styles.wideOnly}>Diagnostic</span>
                </h3>
                <DiagnosticStatus diagnostic={diagnostic} />
              </div>
              <p className={styles.stepText}>Checks your computer science foundations. Required before a personalised path.</p>
              {latest && (
                <div className={styles.result}>
                  <p className={text.label}>Latest result</p>
                  <p className={styles.resultScore}>{latest.correct_count} <small>of {latest.question_count} correct</small></p>
                  <ProgressBar value={latest.correct_count} max={latest.question_count} tone="success" />
                  <p className={text.meta}>Attempt {latest.attempt_number} · <AssessmentDate date={latest.submitted_at} /></p>
                </div>
              )}
              {!diagnostic.version && !diagnostic.inProgress && (
                <p className={text.meta}>New diagnostic attempts are currently unavailable. You can still browse courses, enroll, and study.</p>
              )}
              {(latest || diagnosticNextAction(diagnostic)) && (
                <div className={actions.actions}>
                  <DiagnosticAction diagnostic={diagnostic} />
                  {latest && (
                    <Link href={PATHS.STUDENT.DIAGNOSTIC} className={text.textLink}>View history<Icon name="arrow" size={16} /></Link>
                  )}
                </div>
              )}
            </div>
          </li>
          <li className={styles.step}>
            <span className={styles.stepMarker} aria-hidden="true">2</span>
            <div className={styles.stepBody}>
              <div className={styles.stepHead}>
                <h3>
                  <Link href={`${PATHS.STUDENT.PROFILE}#${PERSONALISATION_SECTION_ID}`} className={text.textLink}>
                    Interests &amp; skills<Icon name="arrow" size={16} />
                  </Link>
                </h3>
              </div>
              <p className={styles.stepText}>Tell eCSkwela what you want to explore and the skills you already have.</p>
            </div>
          </li>
          <li className={styles.step} data-state="upcoming">
            <span className={styles.stepMarker} aria-hidden="true">3</span>
            <div className={styles.stepBody}>
              <div className={styles.stepHead}>
                <h3>Recommended path</h3>
                <StatusChip tone="upcoming">Upcoming</StatusChip>
              </div>
              <p className={styles.stepText}>An explained course sequence with prerequisites that you can review and adopt.</p>
            </div>
          </li>
        </ol>
        <p className={styles.pathNote}>
          <Icon name="info" size={16} />
          <span>Personalised paths arrive in a later release. Your diagnostic results will carry over.</span>
        </p>
      </div>
    </section>
  );
}
