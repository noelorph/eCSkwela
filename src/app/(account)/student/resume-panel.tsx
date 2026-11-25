import Link from "next/link";
import type { readStudentCourseProgress } from "@/src/lib/learning/student";
import { StudentIcon } from "@/src/components/student/student-icons";
import ui from "@/src/components/student/student-ui.module.css";
import type { HomeEnrollment } from "./home-metrics";
import { courseStatus, isStudyPaused, progressPercent } from "./student-home-model";
import styles from "./student-home.module.css";

type HomeCourseProgress = NonNullable<Awaited<ReturnType<typeof readStudentCourseProgress>>>;

function CourseStatus({ course }: { course: HomeEnrollment }) {
  const { label, tone } = courseStatus(course);
  return <span className={ui.chip} data-tone={tone}>{label}</span>;
}

function ProgressCount({ label, done, total, showBar }: { label: string; done: number; total: number; showBar: boolean }) {
  return (
    <>
      <div className={styles.progressRow}><span>{label}</span><strong>{done}/{total}</strong></div>
      {showBar && (
        <div className={ui.bar} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
          <span style={{ inlineSize: `${progressPercent(done, total)}%` }} />
        </div>
      )}
    </>
  );
}

function FeaturedCourse({ course, progress }: { course: HomeEnrollment; progress: HomeCourseProgress | null }) {
  const path = `/student/courses/${course.id}`;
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
          <StudentIcon name="play" size={16} />
          <div>
            <p className={ui.label}>{nextLesson ? "Next required lesson" : "Required lessons"}</p>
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
      <div className={ui.actions}>
        <Link href={`${path}/learn?lesson=resume`} data-phase-one-action="primary" aria-describedby={titleId}>
          Continue learning<StudentIcon name="arrow" size={16} />
        </Link>
        <Link href={`${path}/progress`} data-phase-one-action="secondary" aria-describedby={titleId}>Course progress</Link>
      </div>
    </div>
  );
}

function CourseRow({ course }: { course: HomeEnrollment }) {
  const path = `/student/courses/${course.id}`;
  const titleId = `course-${course.id}`;
  return (
    <li className={styles.courseRow}>
      <div className={styles.courseRowMain}>
        <h3 id={titleId}>{course.title}</h3>
        <CourseStatus course={course} />
      </div>
      <div className={styles.courseRowLinks}>
        {isStudyPaused(course) ? (
          <Link href={path} className={ui.textLink} aria-describedby={titleId}>Course details</Link>
        ) : (
          <Link href={`${path}/learn?lesson=resume`} className={ui.textLink} aria-describedby={titleId}>
            {course.completed ? "Review lessons" : "Continue learning"}
          </Link>
        )}
        <Link href={`${path}/progress`} className={ui.textLink} aria-describedby={titleId}>Course progress</Link>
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
      <div className={styles.empty}>
        <span className={styles.emptyIcon}><StudentIcon name="courses" /></span>
        <h3>No courses yet</h3>
        <p>Enrol in a supplementary course and your next lesson will appear here. You can enrol before taking the diagnostic.</p>
      </div>
      <div>
        <h3 className={ui.label} id="how-courses-work-heading">How a course works</h3>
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
    <section aria-labelledby="continue-learning-heading" className={ui.panel}>
      <div className={ui.panelHeader}>
        <h2 id="continue-learning-heading"><StudentIcon name="play" />{hasCourses ? "Continue learning" : "Find a course"}</h2>
        <span className={ui.label}>Resume</span>
      </div>
      <div className={ui.panelBody}>
        {!hasCourses && <EmptyResume />}
        {featured && <FeaturedCourse course={featured} progress={progress} />}
        {hasCourses && !featured && (
          <p className={ui.meta}>Your enrolled courses are complete or paused. Review them below or find your next course.</p>
        )}
        {others.length > 0 && (
          <div>
            <h3 className={ui.label} id="other-courses-heading">{featured ? "Other courses" : "Your courses"}</h3>
            <ul className={styles.courseList} aria-labelledby="other-courses-heading">
              {others.map((course) => <CourseRow key={course.id} course={course} />)}
            </ul>
          </div>
        )}
      </div>
      {hasCourses && (
        <div className={ui.panelFooter}>
          <Link href="/student/courses" className={ui.textLink}>View all courses<StudentIcon name="arrow" size={16} /></Link>
        </div>
      )}
    </section>
  );
}
