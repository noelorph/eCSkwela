import { Link } from "@/src/components/ui/navigation-link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PATHS } from "@/src/config/paths";
import { AccessUnavailable } from "@/src/features/accounts/access/components/access-unavailable";
import { canRenderCoursePage } from "@/src/features/accounts/access/server/course-page-access.server";
import { readProfessorCourseProgress } from "@/src/features/learning/progress/queries/get-professor-course-progress.server";
import { EmptyState } from "@/src/components/ui/empty-state";
import { Icon } from "@/src/components/ui/icon";
import { PageFallback } from "@/src/components/ui/page-fallback";
import { PageHeader } from "@/src/components/ui/page-header";
import { StatusChip, type StatusTone } from "@/src/components/ui/status-chip";
import actions from "@/src/components/ui/actions.module.css";
import panel from "@/src/components/ui/panel.module.css";
import text from "@/src/components/ui/text.module.css";
import styles from "../../professor.module.css";

export const metadata = { title: "Course progress" };

const progressStatus = {
  enrolled: { label: "Enrolled", tone: "neutral" },
  in_progress: { label: "In progress", tone: "progress" },
  completed: { label: "Completed", tone: "success" },
} satisfies Record<string, { label: string; tone: StatusTone }>;

export default function Page({ params }: PageProps<"/professor/progress/[courseId]">) {
  return (
    <Suspense fallback={<PageFallback status="Loading course progress" navigationLinks={2} />}>
      <ProfessorProgress params={params} />
    </Suspense>
  );
}

async function ProfessorProgress({ params }: Pick<PageProps<"/professor/progress/[courseId]">, "params">) {
  if (!await canRenderCoursePage("professor")) return <AccessUnavailable />;
  const { courseId } = await params;
  const progress = await readProfessorCourseProgress(courseId);
  if (!progress) notFound();
  const { course, counts, roster } = progress;

  return (
    <>
      <nav aria-label="Course navigation" className={actions.actions}>
        <Link href={PATHS.PROFESSOR.COURSE(course.version_id)} className={text.textLink}><Icon name="arrow-left" size={16} />Back to course</Link>
        <Link href={PATHS.PROFESSOR.HOME} className={text.textLink}>Your courses</Link>
      </nav>
      <PageHeader title="Course progress" description={course.title} />
      <section aria-labelledby="enrollment-summary-heading" className={styles.header}>
        <h2 id="enrollment-summary-heading" className={text.label}>Enrollment summary</h2>
        <dl className={styles.summaryCounts}>
          <div><dt>Enrolled</dt><dd>{counts.enrolled}</dd></div>
          <div><dt>In progress</dt><dd>{counts.inProgress}</dd></div>
          <div><dt>Completed</dt><dd>{counts.completed}</dd></div>
        </dl>
      </section>
      <section aria-labelledby="student-roster-heading" className={panel.panel}>
        <div className={panel.panelHeader}>
          <h2 id="student-roster-heading"><Icon name="user" />Student roster</h2>
          <span className={text.label}>{roster.length}</span>
        </div>
        <div className={panel.panelBody}>
          {roster.length ? (
            <ul role="list" className={styles.roster}>
              {roster.map((student) => {
                const status = progressStatus[student.status];
                return (
                  <li key={student.enrollment_id}>
                    <h3>{student.full_name}</h3>
                    <dl className={styles.studentFacts}>
                      <div><dt>Status</dt><dd><StatusChip tone={status.tone}>{status.label}</StatusChip></dd></div>
                      <div><dt>Enrolled version</dt><dd>{student.version_number}</dd></div>
                      <div><dt>Required lessons complete</dt><dd>{student.confirmed_lessons} of {student.required_lessons}</dd></div>
                      <div><dt>Required assessments passed</dt><dd>{student.passed_assessments} of {student.required_assessments}</dd></div>
                    </dl>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState icon="user"><p>No students are enrolled in this course yet.</p></EmptyState>
          )}
        </div>
      </section>
    </>
  );
}
