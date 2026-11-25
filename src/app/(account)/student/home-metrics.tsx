import type { ReactNode } from "react";
import type { listStudentBadges, listStudentEnrollments } from "@/src/lib/learning/student";
import type { readStudentDiagnostic } from "@/src/lib/assessments/diagnostic";
import { StudentIcon, type StudentIconName } from "@/src/components/student/student-icons";
import { AssessmentDate } from "./assessment-history";
import { homeMetricCounts } from "./student-home-model";
import styles from "./student-home.module.css";

export type HomeEnrollment = Awaited<ReturnType<typeof listStudentEnrollments>>[number];
export type HomeBadge = Awaited<ReturnType<typeof listStudentBadges>>[number];
export type HomeDiagnostic = Awaited<ReturnType<typeof readStudentDiagnostic>>;

function Metric({ icon, label, value, note }: { icon: StudentIconName; label: string; value: ReactNode; note: ReactNode }) {
  return (
    <div className={styles.metric}>
      <dt><StudentIcon name={icon} size={16} />{label}</dt>
      <dd className={styles.metricValue}>{value}</dd>
      <dd className={styles.metricNote}>{note}</dd>
    </div>
  );
}

export function HomeMetrics({ enrolled, badges, diagnostic }: {
  enrolled: ReadonlyArray<HomeEnrollment>;
  badges: ReadonlyArray<HomeBadge>;
  diagnostic: HomeDiagnostic;
}) {
  const { inProgress, paused, completed } = homeMetricCounts(enrolled);
  const [latestBadge] = badges;
  const [latestResult] = diagnostic.completed;

  return (
    <section aria-labelledby="progress-metrics-heading">
      <h2 id="progress-metrics-heading" className="sr-only">Your progress</h2>
      <dl className={styles.metrics}>
        <Metric icon="layers" label="In progress" value={inProgress}
          note={enrolled.length === 0 ? "No active courses" : paused ? `${paused} paused` : "None paused"} />
        <Metric icon="check" label="Completed" value={completed} note={completed ? "Verified" : "None yet"} />
        <Metric icon="award" label="Badges" value={badges.length}
          note={latestBadge ? <>Latest <AssessmentDate date={latestBadge.completed_at} /></> : "None yet"} />
        <Metric icon="diagnostic" label="Diagnostic"
          value={latestResult
            ? <>{latestResult.correct_count}<small>/{latestResult.question_count}</small></>
            : <><span aria-hidden="true">—</span><span className="sr-only">No result</span></>}
          note={latestResult
            ? <>Attempt {latestResult.attempt_number} · <AssessmentDate date={latestResult.submitted_at} /></>
            : diagnostic.inProgress ? "In progress" : "Not taken"} />
      </dl>
    </section>
  );
}
