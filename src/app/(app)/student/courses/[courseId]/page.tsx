import { Link } from "@/src/components/ui/navigation-link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PATHS } from "@/src/config/paths";
import { enrollInCourse } from "@/src/features/learning/enrollment/actions/enroll-in-course";
import { setCourseBookmark } from "@/src/features/learning/enrollment/actions/set-course-bookmark";
import { CourseActionForm } from "@/src/features/courses/shared/components/course-action-form";
import { AccessUnavailable } from "@/src/features/accounts/access/components/access-unavailable";
import { canRenderCoursePage } from "@/src/features/accounts/access/server/course-page-access.server";
import { listStudentCourseAttemptResults } from "@/src/features/assessments/queries/get-attempt-results.server";
import { readStudentCourse } from "@/src/features/courses/catalogue/queries/get-student-course.server";
import { AssessmentHistory } from "@/src/features/assessments/components/assessment-history";
import { CourseAvailabilityNotice } from "@/src/features/courses/catalogue/components/course-availability-notice";
import { Checklist, ChecklistItem } from "@/src/features/learning/progress/components/checklist";
import { ButtonLink } from "@/src/components/ui/button";
import { Icon } from "@/src/components/ui/icon";
import { PageFallback } from "@/src/components/ui/page-fallback";
import { PageHeader } from "@/src/components/ui/page-header";
import { StatusChip } from "@/src/components/ui/status-chip";
import actions from "@/src/components/ui/actions.module.css";
import panel from "@/src/components/ui/panel.module.css";
import text from "@/src/components/ui/text.module.css";
import styles from "../../student-pages.module.css";

export const metadata = { title: "Course details" };

export default function Page({ params }: PageProps<"/student/courses/[courseId]">) {
  return (
    <Suspense fallback={<PageFallback status="Loading course details" navigationLinks={1} />}>
      <CourseDetails params={params} />
    </Suspense>
  );
}

async function CourseDetails({ params }: Pick<PageProps<"/student/courses/[courseId]">, "params">) {
  if (!await canRenderCoursePage("student")) return <AccessUnavailable />;
  const { courseId } = await params;
  const course = await readStudentCourse(courseId);
  if (!course) notFound();
  const canEnroll = course.availability === "published" && !course.enrollment;
  const canStudy = course.enrollment && course.availability !== "unpublished";
  const pastResults = course.enrollment && course.availability === "unpublished"
    ? await listStudentCourseAttemptResults(course.id)
    : [];

  return (
    <>
      <Link href={PATHS.STUDENT.COURSES} className={`${text.textLink} ${styles.back}`}>
        <Icon name="arrow-left" size={16} />Browse courses
      </Link>
      <PageHeader title={course.title ?? "Course"} description={course.summary} />
      <div className={styles.meta}>
        {course.enrollment ? (
          <>
            <StatusChip tone="success">Enrolled</StatusChip>
            <p className={text.meta}>Enrolled in version {course.version_number}</p>
          </>
        ) : <p className={text.label}>Version {course.version_number}</p>}
      </div>
      {course.enrollment && <CourseAvailabilityNotice availability={course.availability} />}
      <div className={actions.actions}>
        {canStudy && (
          <ButtonLink href={`${PATHS.STUDENT.COURSE_LEARN(course.id)}?lesson=resume`} variant="primary">
            <Icon name="play" size={16} />Continue learning
          </ButtonLink>
        )}
        {course.enrollment && (
          <ButtonLink href={PATHS.STUDENT.COURSE_PROGRESS(course.id)}>Course progress</ButtonLink>
        )}
        {canEnroll && (
          <CourseActionForm action={enrollInCourse} label="Enroll" pendingMessage="Enrolling"
            fields={{ course_id: course.id, version_id: course.version_id }} />
        )}
        {(course.availability === "published" || course.saved) && (
          <CourseActionForm action={setCourseBookmark} fields={{ course_id: course.id, saved: String(!course.saved) }}
            label={course.saved ? "Remove from saved courses" : "Save course"}
            pendingMessage={course.saved ? "Removing bookmark" : "Saving course"} variant="secondary" />
        )}
      </div>
      <div className={styles.columns}>
        <section aria-labelledby="prerequisite-heading" className={panel.panel}>
          <div className={panel.panelHeader}>
            <h2 id="prerequisite-heading"><Icon name="layers" />Prerequisites</h2>
            <span className={text.label}>{course.prerequisites.length}</span>
          </div>
          <div className={panel.panelBody}>
            {course.prerequisites.length ? (
              <>
                <p className={text.meta}>{canEnroll ? "You can enroll and study now. " : ""}Complete the prerequisites to finish this course.</p>
                <Checklist>
                  {course.prerequisites.map((prerequisite) => (
                    <ChecklistItem key={prerequisite.course_id} complete={prerequisite.completed}
                      title={prerequisite.title ?? "Unavailable prerequisite course"}
                      href={prerequisite.title ? PATHS.STUDENT.COURSE(prerequisite.course_id) : undefined} />
                  ))}
                </Checklist>
              </>
            ) : <p className={text.meta}>This course has no prerequisites.</p>}
          </div>
        </section>
        {pastResults.length > 0 && (
          <section aria-labelledby="assessment-history-heading" className={panel.panel}>
            <div className={panel.panelHeader}>
              <h2 id="assessment-history-heading"><Icon name="diagnostic" />Assessment history</h2>
            </div>
            <div className={panel.panelBody}>
              <AssessmentHistory attempts={pastResults} />
            </div>
          </section>
        )}
      </div>
    </>
  );
}
