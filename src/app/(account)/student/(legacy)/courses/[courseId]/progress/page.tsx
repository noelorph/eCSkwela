import Link from "next/link";
import { notFound } from "next/navigation";
import { AccessUnavailable } from "@/src/features/accounts/access/access-unavailable";
import { canRenderCoursePage } from "@/src/features/accounts/access/course-page-access";
import { PageTitle } from "@/src/components/ui/page-title";
import { readStudentCourseProgress } from "@/src/features/learning/progress/student-progress.server";
import { AssessmentHistory } from "@/src/features/assessments/attempts/assessment-history";
import { CourseBadge } from "@/src/features/learning/progress/course-badge";
import { CourseProgressStatus } from "@/src/features/learning/progress/course-progress-status";
import { CourseAvailabilityNotice } from "@/src/features/courses/catalogue/course-availability-notice";
import { CompletionRecheck } from "@/src/features/learning/progress/completion-recheck";

export const metadata = { title: "Course progress" };

function ChecklistItem({ title, href, complete, completeLabel = "Complete" }: {
  title: string;
  href?: string;
  complete: boolean;
  completeLabel?: string;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-1">
      {href ? <Link href={href} className="phase-one-link min-w-0">{title}</Link> : <span>{title}</span>}
      <span className={complete ? "text-sm font-semibold text-green-800" : "text-sm font-semibold text-amber-900"}>
        {complete ? completeLabel : "To do"}
      </span>
    </li>
  );
}

export default async function Page({ params }: PageProps<"/student/courses/[courseId]/progress">) {
  if (!await canRenderCoursePage("student")) return <AccessUnavailable />;
  const { courseId } = await params;
  const progress = await readStudentCourseProgress(courseId);
  if (!progress) notFound();
  const { course, enrollment_id, started, lessons, assessments, prerequisites, badge, results, canRecheckCompletion } = progress;
  const path = `/student/courses/${course.id}`;
  const isPaused = course.availability === "unpublished";

  return (
    <>
      <nav aria-label="Course navigation" className="flex flex-wrap gap-x-4">
        <Link href={path} className="phase-one-link">Back to course</Link>
        <Link href="/student" className="phase-one-link">Student home</Link>
      </nav>
      <PageTitle>Course progress</PageTitle>
      <div className="grid min-w-0 max-w-[45rem] gap-5 rounded-2xl border border-slate-300 bg-white p-5 sm:p-8">
        <div>
          <h2 className="text-xl font-semibold">{course.title}</h2>
          {(!isPaused || badge) && <CourseProgressStatus completed={Boolean(badge)} started={started} />}
          <p className="text-sm text-slate-600">Enrolled in version {course.version_number}</p>
        </div>
        <CourseAvailabilityNotice availability={course.availability} />
        {isPaused ? (
          <section aria-labelledby="assessment-history-heading" className="grid gap-2">
            <h2 id="assessment-history-heading" className="text-xl font-semibold">Assessment history</h2>
            {results.length ? <AssessmentHistory attempts={results} /> : <p>No submitted assessment results yet.</p>}
          </section>
        ) : (
          <section aria-labelledby="completion-heading" className="grid gap-4">
            <h2 id="completion-heading" className="text-xl font-semibold">Completion checklist</h2>
            <div>
              <h3 className="font-semibold">Required lessons</h3>
              {lessons.length ? (
                <ul role="list" className="divide-y divide-slate-200">
                  {lessons.map((lesson) => (
                    <ChecklistItem key={lesson.id} title={lesson.title ?? "Required lesson"} complete={lesson.confirmed}
                      href={`${path}/learn?lesson=${lesson.id}`} />
                  ))}
                </ul>
              ) : <p>No required lessons.</p>}
            </div>
            <div>
              <h3 className="font-semibold">Required assessments</h3>
              {assessments.length ? (
                <ul role="list" className="divide-y divide-slate-200">
                  {assessments.map((assessment) => (
                    <ChecklistItem key={assessment.id} title={assessment.title ?? "Required assessment"} complete={assessment.passed}
                      completeLabel="Passed" href={`${path}/learn#assessment-${assessment.id}`} />
                  ))}
                </ul>
              ) : <p>No required assessments.</p>}
            </div>
            <div>
              <h3 className="font-semibold">Prerequisites</h3>
              {prerequisites.length ? (
                <ul role="list" className="divide-y divide-slate-200">
                  {prerequisites.map((prerequisite) => (
                    <ChecklistItem key={prerequisite.course_id} complete={prerequisite.completed}
                      title={prerequisite.title ?? "Unavailable prerequisite course"}
                      href={prerequisite.title ? `/student/courses/${prerequisite.course_id}` : undefined} />
                  ))}
                </ul>
              ) : <p>No prerequisites.</p>}
            </div>
            <CompletionRecheck courseId={course.id} enrollmentId={enrollment_id}
              canRecheck={canRecheckCompletion} completed={Boolean(badge)} />
          </section>
        )}
        {badge && (
          <section aria-labelledby="earned-badge-heading" className="grid gap-2">
            <h2 id="earned-badge-heading" className="text-xl font-semibold">Earned badge</h2>
            <CourseBadge badge={badge} />
          </section>
        )}
      </div>
    </>
  );
}
