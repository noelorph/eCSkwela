import { Link } from "@/src/components/ui/navigation-link";
import { PATHS } from "@/src/config/paths";
import type { readStudentCourseProgress } from "@/src/features/learning/progress/queries/get-student-course-progress.server";
import { Icon } from "@/src/components/ui/icon";
import panel from "@/src/components/ui/panel.module.css";
import text from "@/src/components/ui/text.module.css";
import actions from "@/src/components/ui/actions.module.css";
import type { HomeEnrollment } from "./home-metrics";
import { courseStatus, isStudyPaused } from "@/src/features/learning/progress/presentation/course-status";
import { ProgressBar } from "@/src/components/ui/progress-bar";
import { EmptyState } from "@/src/components/ui/empty-state";
import { StatusChip } from "@/src/components/ui/status-chip";
import styles from "./student-home.module.css";

type HomeCourseProgress = NonNullable<Awaited<ReturnType<typeof readStudentCourseProgress>>>;

function CourseStatus({ course }: { course: HomeEnrollment }) {
  const { label, tone } = courseStatus(course);
  return <StatusChip tone={tone}>{label}</StatusChip>;
}

function ProgressCount({ label, done, total, showBar }: { label: string; done: number; total: number; showBar: boolean }) {
  return (
    <>
      <div className={styles.progressRow}><span>{label}</span><strong>{done}/{total}</strong></div>
      {showBar && <ProgressBar value={done} max={total} label={label} />}
    </>
  );
}

function FeaturedCourse({ course, progress }: { course: HomeEnrollment; progress: HomeCourseProgress | null }) {
  const titleId = `course-${course.id}`;
  const lessons = progress?.lessons ?? [];
  const assessments = progress?.assessments ?? [];
  const nextLesson = lessons.find((lesson) => !lesson.confirmed);

  return (
    <div className={styles.featured}>
      <div className={styles.featuredTitle}>
        <h3 id={titleId}>{course.title}</h3>
        <span className={styles.version}>v{course.version_number}</span>
        <CourseStatus course={course} />
      </div>
      {lessons.length > 0 && (
        <div className={styles.nextLesson}>
          <Icon name="play" size={16} />
          <div>
            <p className={text.label}>{nextLesson ? "Next required lesson" : "Required lessons"}</p>
            <p className={styles.nextLessonTitle}>{nextLesson ? nextLesson.title : "All required lessons confirmed"}</p>
          </div>
        </div>
      )}
      {(lessons.length > 0 || assessments.length > 0) && (
        <div className={styles.progress}>
          {lessons.length > 0 && (
            <ProgressCount label="Required lessons confirmed" done={lessons.filter((lesson) => lesson.confirmed).length}
              total={lessons.length} showBar />
          )}
          {assessments.length > 0 && (
            <ProgressCount label="Required assessments passed" done={assessments.filter((assessment) => assessment.passed).length}
              total={assessments.length} showBar={false} />
          )}
        </div>
      )}
      <div className={actions.actions}>
        <Link href={`${PATHS.STUDENT.COURSE_LEARN(course.id)}?lesson=resume`} data-phase-one-action="primary" aria-describedby={titleId}>
          Continue learning<Icon name="arrow" size={16} />
        </Link>
        <Link href={PATHS.STUDENT.COURSE_PROGRESS(course.id)} data-phase-one-action="secondary" aria-describedby={titleId}>Course progress</Link>
      </div>
    </div>
  );
}

function CourseRow({ course }: { course: HomeEnrollment }) {
  const titleId = `course-${course.id}`;
  return (
    <li className={styles.courseRow}>
      <div className={styles.courseRowMain}>
        <h3 id={titleId}>{course.title}</h3>
        <CourseStatus course={course} />
      </div>
      <div className={styles.courseRowLinks}>
        {isStudyPaused(course) ? (
          <Link href={PATHS.STUDENT.COURSE(course.id)} className={text.textLink} aria-describedby={titleId}>Course details</Link>
        ) : (
          <Link href={`${PATHS.STUDENT.COURSE_LEARN(course.id)}?lesson=resume`} className={text.textLink} aria-describedby={titleId}>
            {course.completed ? "Review lessons" : "Continue learning"}
          </Link>
        )}
        <Link href={PATHS.STUDENT.COURSE_PROGRESS(course.id)} className={text.textLink} aria-describedby={titleId}>Course progress</Link>
      </div>
    </li>
  );
}

const courseSteps = [
  { title: "Enrol in a course", text: "Each course page lists its prerequisites before you start." },
  { title: "Study the required lessons", text: "Confirm each lesson as you finish it. Your place is saved." },
  { title: "Pass the required assessment", text: "Your results stay in your course progress." },
  { title: "Earn a verified badge", text: "Completed courses appear under Earned badges." },
];

function EmptyResume() {
  return (
    <>
      <EmptyState icon="courses">
        <h3>No courses yet</h3>
        <p>Enrol in a supplementary course and your next lesson will appear here. You can enrol before taking the diagnostic.</p>
      </EmptyState>
      <div>
        <h3 className={text.label} id="how-courses-work-heading">How a course works</h3>
        <ol className={styles.how} aria-labelledby="how-courses-work-heading">
          {courseSteps.map((step, index) => (
            <li key={step.title}>
              <span className={styles.howNumber} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
              <div>
                <p className={styles.howTitle}>{step.title}</p>
                <p className={styles.stepText}>{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </>
  );
}

export function ResumePanel({ featured, progress, others }: {
  featured: HomeEnrollment | null;
  progress: HomeCourseProgress | null;
  others: ReadonlyArray<HomeEnrollment>;
}) {
  const hasCourses = featured !== null || others.length > 0;
  return (
    <section aria-labelledby="continue-learning-heading" className={panel.panel}>
      <div className={panel.panelHeader}>
        <h2 id="continue-learning-heading"><Icon name="play" />{hasCourses ? "Continue learning" : "Find a course"}</h2>
        <span className={text.label}>Resume</span>
      </div>
      <div className={panel.panelBody}>
        {!hasCourses && <EmptyResume />}
        {featured && <FeaturedCourse course={featured} progress={progress} />}
        {hasCourses && !featured && (
          <p className={text.meta}>Your enrolled courses are complete or paused. Review them below or find your next course.</p>
        )}
        {others.length > 0 && (
          <div>
            <h3 className={text.label} id="other-courses-heading">{featured ? "Other courses" : "Your courses"}</h3>
            <ul className={styles.courseList} aria-labelledby="other-courses-heading">
              {others.map((course) => <CourseRow key={course.id} course={course} />)}
            </ul>
          </div>
        )}
      </div>
      {hasCourses && (
        <div className={panel.panelFooter}>
          <Link href={`${PATHS.STUDENT.COURSES}?view=all`} className={text.textLink}>View all courses<Icon name="arrow" size={16} /></Link>
        </div>
      )}
    </section>
  );
}
