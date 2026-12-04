import { Link } from "@/src/components/ui/navigation-link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { PATHS } from "@/src/config/paths";
import { AccessUnavailable } from "@/src/features/accounts/access/components/access-unavailable";
import { canRenderCoursePage } from "@/src/features/accounts/access/server/course-page-access.server";
import { readStudentCourseProgress } from "@/src/features/learning/progress/queries/get-student-course-progress.server";
import { AssessmentHistory } from "@/src/features/assessments/components/assessment-history";
import { CourseBadge } from "@/src/features/learning/progress/components/course-badge";
import { courseStatus } from "@/src/features/learning/progress/presentation/course-status";
import { Checklist, ChecklistItem } from "@/src/features/learning/progress/components/checklist";
import { CourseAvailabilityNotice } from "@/src/features/courses/catalogue/components/course-availability-notice";
import { CompletionRecheck } from "@/src/features/learning/progress/components/completion-recheck";
import { Icon } from "@/src/components/ui/icon";
import { PageFallback } from "@/src/components/ui/page-fallback";
import { PageHeader } from "@/src/components/ui/page-header";
import { ProgressBar } from "@/src/components/ui/progress-bar";
import { StatusChip } from "@/src/components/ui/status-chip";
import actions from "@/src/components/ui/actions.module.css";
import panel from "@/src/components/ui/panel.module.css";
import text from "@/src/components/ui/text.module.css";
import styles from "../../../student-pages.module.css";

export const metadata = { title: "Course progress" };

export default function Page({ params }: PageProps<"/student/courses/[courseId]/progress">) {
  return (
    <Suspense fallback={<PageFallback status="Loading course progress" navigationLinks={2} description={false} />}>
      <CourseProgress params={params} />
    </Suspense>
  );
}

function Requirement({ title, done, total, children, empty }: {
  title: string;
  done: number;
  total: number;
  children: ReactNode;
  empty: string;
}) {
  return (
    <div className={styles.group}>
      <div className={styles.progressHead}>
        <h3 className={styles.subheading}>{title}</h3>
        {total > 0 && <span className={styles.count}>{done}/{total}</span>}
      </div>
      {total > 0 && <ProgressBar value={done} max={total} label={title} />}
      {total > 0 ? children : <p className={text.meta}>{empty}</p>}
    </div>
  );
}

async function CourseProgress({ params }: Pick<PageProps<"/student/courses/[courseId]/progress">, "params">) {
  if (!await canRenderCoursePage("student")) return <AccessUnavailable />;
  const { courseId } = await params;
  const progress = await readStudentCourseProgress(courseId);
  if (!progress) notFound();
  const { course, enrollment_id, started, lessons, assessments, prerequisites, badge, results, canRecheckCompletion } = progress;
  const learnPath = PATHS.STUDENT.COURSE_LEARN(course.id);
  const isPaused = course.availability === "unpublished";
  const status = courseStatus({ completed: Boolean(badge), started, availability: course.availability });

  return (
    <>
      <nav aria-label="Course navigation" className={actions.actions}>
        <Link href={PATHS.STUDENT.COURSE(course.id)} className={text.textLink}><Icon name="arrow-left" size={16} />Back to course</Link>
        <Link href={PATHS.STUDENT.HOME} className={text.textLink}>Student home</Link>
      </nav>
      <PageHeader title="Course progress" />
      <div className={styles.courseLine}>
        <h2 className={styles.courseName}>{course.title}</h2>
        <div className={styles.meta}>
          {(!isPaused || badge) && <StatusChip tone={status.tone}>{status.label}</StatusChip>}
          <p className={text.meta}>Enrolled in version {course.version_number}</p>
        </div>
      </div>
      <CourseAvailabilityNotice availability={course.availability} />
      <div className={styles.columns}>
        {isPaused ? (
          <section aria-labelledby="assessment-history-heading" className={panel.panel}>
            <div className={panel.panelHeader}>
              <h2 id="assessment-history-heading"><Icon name="diagnostic" />Assessment history</h2>
            </div>
            <div className={panel.panelBody}>
              {results.length ? <AssessmentHistory attempts={results} /> : <p className={text.meta}>No submitted assessment results yet.</p>}
            </div>
          </section>
        ) : (
          <section aria-labelledby="completion-heading" className={panel.panel}>
            <div className={panel.panelHeader}>
              <h2 id="completion-heading"><Icon name="check" />Completion checklist</h2>
            </div>
            <div className={panel.panelBody}>
              <Requirement title="Required lessons" done={lessons.filter(({ confirmed }) => confirmed).length}
                total={lessons.length} empty="No required lessons.">
                <Checklist>
                  {lessons.map((lesson) => (
                    <ChecklistItem key={lesson.id} title={lesson.title ?? "Required lesson"} complete={lesson.confirmed}
                      href={`${learnPath}?lesson=${lesson.id}`} />
                  ))}
                </Checklist>
              </Requirement>
              <Requirement title="Required assessments" done={assessments.filter(({ passed }) => passed).length}
                total={assessments.length} empty="No required assessments.">
                <Checklist>
                  {assessments.map((assessment) => (
                    <ChecklistItem key={assessment.id} title={assessment.title ?? "Required assessment"} complete={assessment.passed}
                      completeLabel="Passed" href={`${learnPath}#assessment-${assessment.id}`} />
                  ))}
                </Checklist>
              </Requirement>
              <Requirement title="Prerequisites" done={prerequisites.filter(({ completed }) => completed).length}
                total={prerequisites.length} empty="No prerequisites.">
                <Checklist>
                  {prerequisites.map((prerequisite) => (
                    <ChecklistItem key={prerequisite.course_id} complete={prerequisite.completed}
                      title={prerequisite.title ?? "Unavailable prerequisite course"}
                      href={prerequisite.title ? PATHS.STUDENT.COURSE(prerequisite.course_id) : undefined} />
                  ))}
                </Checklist>
              </Requirement>
              <div className={actions.actions}>
                <CompletionRecheck courseId={course.id} enrollmentId={enrollment_id}
                  canRecheck={canRecheckCompletion} completed={Boolean(badge)} />
              </div>
            </div>
          </section>
        )}
        {badge && (
          <section aria-labelledby="earned-badge-heading" className={panel.panel}>
            <div className={panel.panelHeader}>
              <h2 id="earned-badge-heading"><Icon name="award" />Earned badge</h2>
            </div>
            <div className={panel.panelBody}>
              <CourseBadge badge={badge} />
            </div>
          </section>
        )}
      </div>
    </>
  );
}
