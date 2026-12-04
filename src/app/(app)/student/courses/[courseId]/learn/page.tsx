import { Link } from "@/src/components/ui/navigation-link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PATHS } from "@/src/config/paths";
import { startAssessment } from "@/src/features/assessments/actions/start-attempt";
import { CourseActionForm } from "@/src/features/courses/shared/components/course-action-form";
import { AccessUnavailable } from "@/src/features/accounts/access/components/access-unavailable";
import { canRenderCoursePage } from "@/src/features/accounts/access/server/course-page-access.server";
import { LessonMarkdown } from "@/src/features/courses/shared/components/lesson-markdown";
import { VideoLesson } from "@/src/features/learning/study/components/video-lesson";
import { readStudentCourse } from "@/src/features/courses/catalogue/queries/get-student-course.server";
import { readStudentStudy } from "@/src/features/learning/study/queries/read-student-study.server";
import { AssessmentHistory } from "@/src/features/assessments/components/assessment-history";
import { describeAttempts, describeFeedback } from "@/src/features/assessments/presentation/assessment-policy-labels";
import { LessonCompletion } from "@/src/features/learning/study/components/lesson-completion";
import { LessonHeading } from "@/src/features/learning/study/components/lesson-heading";
import { LessonOutline } from "@/src/features/learning/study/components/lesson-outline";
import { ButtonLink } from "@/src/components/ui/button";
import { EmptyState } from "@/src/components/ui/empty-state";
import { Icon } from "@/src/components/ui/icon";
import { PageFallback } from "@/src/components/ui/page-fallback";
import { PageTitle } from "@/src/components/ui/page-title";
import { StatusChip } from "@/src/components/ui/status-chip";
import actions from "@/src/components/ui/actions.module.css";
import panel from "@/src/components/ui/panel.module.css";
import text from "@/src/components/ui/text.module.css";
import study from "@/src/features/learning/study/components/lesson-study.module.css";
import styles from "../../../student-pages.module.css";

export const metadata = { title: "Study course" };

export default function Page(props: PageProps<"/student/courses/[courseId]/learn">) {
  return (
    <Suspense fallback={<PageFallback status="Loading study workspace" navigationLinks={2} description={false} />}>
      <Study {...props} />
    </Suspense>
  );
}

async function Study({ params, searchParams }: PageProps<"/student/courses/[courseId]/learn">) {
  if (!await canRenderCoursePage("student")) return <AccessUnavailable />;
  const { courseId } = await params;
  const { lesson: requestedLesson } = await searchParams;
  const studyRecord = await readStudentStudy(courseId);
  if (!studyRecord) {
    const course = await readStudentCourse(courseId);
    if (course?.enrollment && course.availability === "unpublished") {
      redirect(PATHS.STUDENT.COURSE(course.id));
    }
    notFound();
  }
  const { course, enrollment, lessons, assessments } = studyRecord;
  const learnPath = PATHS.STUDENT.COURSE_LEARN(course.id);
  const isResume = requestedLesson === "resume";
  if (isResume && studyRecord.resume_lesson_id) {
    redirect(`${learnPath}?lesson=${studyRecord.resume_lesson_id}`);
  }
  const selected = requestedLesson === undefined || isResume ? 0 : lessons.findIndex(({ id }) => id === requestedLesson);
  const lesson = lessons[selected];
  if (selected === -1) notFound();
  const previous = lessons[selected - 1];
  const next = lessons[selected + 1];

  return (
    <>
      <nav aria-label="Course navigation" className={actions.actions}>
        <Link href={PATHS.STUDENT.COURSE(course.id)} className={text.textLink}><Icon name="arrow-left" size={16} />Back to course</Link>
        <Link href={PATHS.STUDENT.COURSE_PROGRESS(course.id)} className={text.textLink}>Course progress</Link>
      </nav>
      {/* The lesson heading takes focus when a lesson is open, so the course title is a plain h1 then. */}
      <div className={styles.group}>
        {lesson ? <h1 className={styles.courseTitle}>{course.title}</h1> : <PageTitle>{course.title}</PageTitle>}
      </div>
      <div className={study.reader}>
        {lesson ? (
          <article aria-labelledby="lesson-heading" className={study.article}>
            <div className={study.articleHead}>
              <div className={study.articleMeta}>
                <span className={text.label}>Lesson {selected + 1} of {lessons.length}</span>
                {lesson.required_for_completion && <StatusChip tone="progress">Required</StatusChip>}
              </div>
              <LessonHeading key={lesson.id} title={lesson.title} />
            </div>
            {course.format === "video" ? (
              <VideoLesson key={`video-${lesson.id}`} lessonId={lesson.id} enrollmentId={enrollment.id}
                videoFileId={lesson.video_file_id} captionFileId={lesson.caption_file_id}
                transcript={lesson.transcript_markdown} label={`${lesson.title ?? "Lesson"} video`} />
            ) : <LessonMarkdown source={lesson.body_markdown ?? ""} />}
            {lesson.required_for_completion && (
              <LessonCompletion key={lesson.id} courseId={course.id} enrollmentId={enrollment.id}
                lessonId={lesson.id} confirmed={lesson.confirmed} />
            )}
            {(previous || next) && (
              <nav aria-label="Adjacent lessons" className={study.adjacent}>
                {previous && (
                  <ButtonLink href={`${learnPath}?lesson=${previous.id}`}><Icon name="arrow-left" size={16} />Previous</ButtonLink>
                )}
                {next && (
                  <ButtonLink href={`${learnPath}?lesson=${next.id}`} data-next="">Next<Icon name="arrow" size={16} /></ButtonLink>
                )}
              </nav>
            )}
          </article>
        ) : (
          <section aria-label="Lessons" className={panel.panel}>
            <div className={panel.panelBody}>
              <EmptyState icon="courses"><p>This course has no lessons available.</p></EmptyState>
            </div>
          </section>
        )}
        {lesson && <LessonOutline lessons={lessons} currentId={lesson.id} courseId={course.id} />}
        {assessments.length > 0 && (
          <div className={study.assessments}>
            {assessments.map((assessment) => (
              <section key={assessment.id} id={`assessment-${assessment.id}`} aria-labelledby={`assessment-heading-${assessment.id}`}
                className={panel.panel}>
                <div className={panel.panelHeader}>
                  <h2 id={`assessment-heading-${assessment.id}`}><Icon name="diagnostic" />{assessment.title}</h2>
                  <span className={text.label}>Assessment</span>
                </div>
                <div className={panel.panelBody}>
                  <dl className={study.facts}>
                    <div><dt>Questions</dt><dd>{assessment.question_count}</dd></div>
                    <div><dt>Passing threshold</dt><dd>{assessment.policy ? `${assessment.policy.passing_percentage}%` : "Unavailable"}</dd></div>
                    <div><dt>Attempts remaining</dt><dd>{describeAttempts(assessment.policy ? assessment.remaining_attempts : "unavailable")}</dd></div>
                    <div><dt>Feedback timing</dt><dd>{describeFeedback(assessment.policy?.feedback)}</dd></div>
                  </dl>
                  <div className={actions.actions}>
                    {assessment.in_progress && assessment.attempt_id ? (
                      <ButtonLink href={PATHS.STUDENT.ATTEMPT(assessment.attempt_id)} variant="primary">Resume assessment</ButtonLink>
                    ) : assessment.remaining_attempts === 0 ? <p className={text.meta}>No attempts remaining.</p> : (
                      <CourseActionForm action={startAssessment} label="Start assessment" pendingMessage="Starting assessment"
                        disabled={!assessment.policy}
                        fields={{ course_id: course.id, enrollment_id: enrollment.id, version_id: assessment.id }} />
                    )}
                  </div>
                  {assessment.results.length > 0 && (
                    <div className={styles.group}>
                      <h3 className={styles.subheading}>Assessment history</h3>
                      <AssessmentHistory attempts={assessment.results} />
                    </div>
                  )}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
