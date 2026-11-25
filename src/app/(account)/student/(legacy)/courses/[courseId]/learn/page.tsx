import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { startAssessment } from "@/src/features/assessments/attempts/actions";
import { CourseActionForm } from "@/src/features/courses/course-action-form";
import { AccessUnavailable } from "@/src/features/accounts/access/access-unavailable";
import { canRenderCoursePage } from "@/src/features/accounts/access/course-page-access";
import { LessonMarkdown } from "@/src/features/courses/lesson-markdown";
import { VideoLesson } from "@/src/features/learning/study/video-lesson";
import { PageTitle } from "@/src/components/ui/page-title";
import { readStudentCourse } from "@/src/features/courses/catalogue/course-details.server";
import { readStudentStudy } from "@/src/features/learning/study/student-study.server";
import { AssessmentHistory } from "@/src/features/assessments/attempts/assessment-history";
import { describeAttempts, describeFeedback } from "@/src/features/assessments/assessment-policy";
import { LessonCompletion } from "@/src/features/learning/study/lesson-completion";
import { LessonHeading } from "@/src/features/learning/study/lesson-heading";

export const metadata = { title: "Study course" };

export default async function Page({ params, searchParams }: PageProps<"/student/courses/[courseId]/learn">) {
  if (!await canRenderCoursePage("student")) return <AccessUnavailable />;
  const { courseId } = await params;
  const { lesson: requestedLesson } = await searchParams;
  const study = await readStudentStudy(courseId);
  if (!study) {
    const course = await readStudentCourse(courseId);
    if (course?.enrollment && course.availability === "unpublished") {
      redirect(`/student/courses/${course.id}`);
    }
    notFound();
  }
  const { course, enrollment, lessons, assessments } = study;
  const path = `/student/courses/${course.id}`;
  const isResume = requestedLesson === "resume";
  if (isResume && study.resume_lesson_id) {
    redirect(`${path}/learn?lesson=${study.resume_lesson_id}`);
  }
  const selected = requestedLesson === undefined || isResume ? 0 : lessons.findIndex(({ id }) => id === requestedLesson);
  const lesson = lessons[selected];
  if (selected === -1) notFound();
  const previous = lessons[selected - 1];
  const next = lessons[selected + 1];

  return (
    <>
      <nav aria-label="Course navigation" className="flex flex-wrap gap-x-4">
        <Link href={path} className="phase-one-link">Back to course</Link>
        <Link href={`${path}/progress`} className="phase-one-link">Course progress</Link>
      </nav>
      {lesson ? <h1>{course.title}</h1> : <PageTitle>{course.title}</PageTitle>}
      <div className="grid min-w-0 items-start gap-5 [overflow-wrap:anywhere] lg:grid-cols-[minmax(0,45rem)_minmax(0,14rem)]">
        {lesson ? (
          <article aria-labelledby="lesson-heading" className="grid min-w-0 max-w-[45rem] gap-5 rounded-2xl border border-slate-300 bg-white p-5 sm:p-8">
            <div className="grid gap-1">
              <p className="text-sm font-semibold text-slate-600">Lesson {selected + 1} of {lessons.length}</p>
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
              <nav aria-label="Adjacent lessons" className="flex flex-wrap gap-2">
                {previous && <Link href={`${path}/learn?lesson=${previous.id}`} data-phase-one-action="secondary">Previous</Link>}
                {next && <Link href={`${path}/learn?lesson=${next.id}`} className="ml-auto" data-phase-one-action="secondary">Next</Link>}
              </nav>
            )}
          </article>
        ) : <p>This course has no lessons available.</p>}
        {lesson && (
          <nav aria-label="Lesson outline" className="min-w-0 max-w-[45rem] rounded-2xl border border-slate-300 bg-white p-4">
            <h2 className="text-xl font-semibold">Course outline</h2>
            <ol className="mt-3 grid gap-1">
              {lessons.map((item) => (
                <li key={item.id}>
                  <Link href={`${path}/learn?lesson=${item.id}`} aria-current={item.id === lesson.id ? "page" : undefined}
                    className="phase-one-link !flex w-full !flex-col !items-start !justify-center rounded-md p-2 aria-[current=page]:bg-blue-50">
                    {item.title}
                    {item.confirmed && <span className="text-xs text-green-800">Complete</span>}
                  </Link>
                </li>
              ))}
            </ol>
          </nav>
        )}
        <div className="grid min-w-0 max-w-[45rem] gap-5 lg:col-start-1">
          {assessments.map((assessment) => (
            <section key={assessment.id} aria-labelledby={`assessment-${assessment.id}`}
              className="grid gap-4 rounded-2xl border border-slate-300 bg-white p-5 sm:p-8">
              <h2 id={`assessment-${assessment.id}`} className="text-xl font-semibold">{assessment.title}</h2>
              <dl className="grid gap-3 sm:grid-cols-2 [&_dt]:text-sm [&_dt]:font-semibold">
                <div><dt>Questions</dt><dd>{assessment.question_count}</dd></div>
                <div><dt>Passing threshold</dt><dd>{assessment.policy ? `${assessment.policy.passing_percentage}%` : "Unavailable"}</dd></div>
                <div><dt>Attempts remaining</dt><dd>{describeAttempts(assessment.policy ? assessment.remaining_attempts : "unavailable")}</dd></div>
                <div><dt>Feedback timing</dt><dd>{describeFeedback(assessment.policy?.feedback)}</dd></div>
              </dl>
              <div className="flex flex-wrap items-start gap-3">
                {assessment.in_progress && assessment.attempt_id ? (
                  <Link href={`/student/attempts/${assessment.attempt_id}`} data-phase-one-action="primary">Resume assessment</Link>
                ) : assessment.remaining_attempts === 0 ? <p>No attempts remaining.</p> : (
                  <CourseActionForm action={startAssessment} label="Start assessment" pendingLabel="Starting assessment…"
                    disabled={!assessment.policy}
                    fields={{ course_id: course.id, enrollment_id: enrollment.id, version_id: assessment.id }} />
                )}
              </div>
              {assessment.results.length > 0 && (
                <div className="grid gap-2">
                  <h3 className="font-semibold">Assessment history</h3>
                  <AssessmentHistory attempts={assessment.results} />
                </div>
              )}
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
