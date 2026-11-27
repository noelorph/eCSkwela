import type { listStudentBadges } from "@/src/features/learning/progress/queries/list-student-badges.server";
import type { listStudentEnrollments } from "@/src/features/learning/enrollment/queries/list-student-enrollments.server";
import type { readStudentDiagnostic } from "@/src/features/assessments/queries/get-student-diagnostic.server";
import { Metric, MetricStrip } from "@/src/components/ui/metric-strip";
import { AssessmentDate } from "@/src/features/assessments/components/assessment-history";
import { homeMetricCounts } from "../_lib/student-home-model";

export type HomeEnrollment = Awaited<ReturnType<typeof listStudentEnrollments>>[number];
export type HomeBadge = Awaited<ReturnType<typeof listStudentBadges>>[number];
export type HomeDiagnostic = Awaited<ReturnType<typeof readStudentDiagnostic>>;

export function HomeMetrics({ enrolled, badges, diagnostic }: {
  enrolled: ReadonlyArray<HomeEnrollment>;
  badges: ReadonlyArray<HomeBadge>;
  diagnostic: HomeDiagnostic;
}) {
  const { inProgress, paused, completed } = homeMetricCounts(enrolled);
  const [latestBadge] = badges;
  const [latestResult] = diagnostic.completed;

  return (
    <MetricStrip id="progress-metrics-heading" label="Your progress">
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
    </MetricStrip>
  );
}
