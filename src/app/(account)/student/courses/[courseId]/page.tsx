import Link from "next/link";
import { notFound } from "next/navigation";
import { enrollInCourse, setCourseBookmark } from "@/src/app/actions/course-learning";
import { CourseActionForm } from "@/src/components/courses/course-action-form";
import { AccessUnavailable } from "@/src/components/account/access-unavailable";
import { canRenderCoursePage } from "@/src/components/courses/course-page-access";
import { PageTitle } from "@/src/components/ui/page-title";
import { listStudentCourseAttemptResults, readStudentCourse } from "@/src/lib/learning/student";
import { AssessmentHistory } from "../../assessment-history";

export const metadata = { title: "Course details" };

export default async function Page({ params }: PageProps<"/student/courses/[courseId]">) {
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
      <Link href="/student/courses" className="phase-one-link justify-self-start">Browse courses</Link>
      <div className="grid min-w-0 max-w-[45rem] gap-5 rounded-2xl border border-slate-300 bg-white p-5 [overflow-wrap:anywhere] sm:p-8">
        <div className="grid gap-2">
          <PageTitle>{course.title}</PageTitle>
          {course.enrollment && <p className="text-sm font-semibold text-green-800">Enrolled in version {course.version_number}</p>}
        </div>
        {course.summary && <p>{course.summary}</p>}
        {course.availability === "unpublished" && (
          <p className="phase-one-notice" data-tone="warning">Study is paused for this course. Your enrollment and learning records are saved.</p>
        )}
        <section aria-labelledby="prerequisite-heading" className="grid gap-2">
          <h2 id="prerequisite-heading" className="text-xl font-semibold">Prerequisites</h2>
          {course.prerequisites.length ? (
            <>
              <p>{canEnroll ? "You can enroll and study now. " : ""}Complete the prerequisites to finish this course.</p>
              <ul className="divide-y divide-slate-200 rounded-xl border border-slate-300 px-4">
                {course.prerequisites.map((prerequisite) => (
                  <li key={prerequisite.course_id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
                    {prerequisite.title ? (
                      <Link href={`/student/courses/${prerequisite.course_id}`} className="phase-one-link">{prerequisite.title}</Link>
                    ) : <span>Unavailable prerequisite course</span>}
                    <span className={prerequisite.completed ? "text-sm font-semibold text-green-800" : "text-sm font-semibold text-amber-900"}>
                      {prerequisite.completed ? "Complete" : "To do"}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : <p>This course has no prerequisites.</p>}
        </section>
        {pastResults.length > 0 && (
          <section aria-labelledby="assessment-history-heading" className="grid gap-2">
            <h2 id="assessment-history-heading" className="text-xl font-semibold">Assessment history</h2>
            <AssessmentHistory attempts={pastResults} />
          </section>
        )}
        <div className="flex flex-wrap items-start gap-3">
          {canStudy && (
            <Link href={`/student/courses/${course.id}/learn?lesson=resume`} data-phase-one-action="primary">Continue learning</Link>
          )}
          {course.enrollment && (
            <Link href={`/student/courses/${course.id}/progress`} data-phase-one-action="secondary">Course progress</Link>
          )}
          {canEnroll && (
            <CourseActionForm action={enrollInCourse} label="Enroll" pendingLabel="Enrolling…"
              fields={{ course_id: course.id, version_id: course.version_id }} />
          )}
          {(course.availability === "published" || course.saved) && (
            <CourseActionForm action={setCourseBookmark} fields={{ course_id: course.id, saved: String(!course.saved) }}
              label={course.saved ? "Remove from saved courses" : "Save course"}
              pendingLabel={course.saved ? "Removing bookmark…" : "Saving course…"} variant="secondary" />
          )}
        </div>
      </div>
    </>
  );
}
