import Link from "next/link";
import { notFound } from "next/navigation";
import { AccessUnavailable } from "@/src/features/accounts/access/access-unavailable";
import { canRenderCoursePage } from "@/src/features/accounts/access/course-page-access";
import { PageTitle } from "@/src/components/ui/page-title";
import { readProfessorCourseProgress } from "@/src/features/learning/progress/professor-progress.server";

export const metadata = { title: "Course progress" };

const progressStatus = {
  enrolled: "Enrolled",
  in_progress: "In progress",
  completed: "Completed",
};

export default async function Page({ params }: PageProps<"/professor/progress/[courseId]">) {
  if (!await canRenderCoursePage("professor")) return <AccessUnavailable />;
  const { courseId } = await params;
  const progress = await readProfessorCourseProgress(courseId);
  if (!progress) notFound();
  const { course, counts, roster } = progress;

  return (
    <>
      <nav aria-label="Course navigation" className="flex flex-wrap gap-x-4">
        <Link href={`/professor/courses/${course.version_id}`} className="phase-one-link">Back to course</Link>
        <Link href="/professor" className="phase-one-link">Your courses</Link>
      </nav>
      <div>
        <PageTitle>Course progress</PageTitle>
        <p className="mt-1 text-slate-600">{course.title}</p>
      </div>
      <section aria-labelledby="enrollment-summary-heading" className="grid gap-3">
        <h2 id="enrollment-summary-heading" className="text-xl font-semibold">Enrollment summary</h2>
        <dl className="grid gap-2 sm:grid-cols-3 sm:gap-3">
          <div className="min-w-0 rounded-xl border border-slate-300 bg-white p-3 sm:p-5">
            <dt className="text-sm font-semibold text-slate-600">Enrolled</dt>
            <dd className="text-2xl font-semibold">{counts.enrolled}</dd>
          </div>
          <div className="min-w-0 rounded-xl border border-slate-300 bg-white p-3 sm:p-5">
            <dt className="text-sm font-semibold text-slate-600">In progress</dt>
            <dd className="text-2xl font-semibold">{counts.inProgress}</dd>
          </div>
          <div className="min-w-0 rounded-xl border border-slate-300 bg-white p-3 sm:p-5">
            <dt className="text-sm font-semibold text-slate-600">Completed</dt>
            <dd className="text-2xl font-semibold">{counts.completed}</dd>
          </div>
        </dl>
      </section>
      <section aria-labelledby="student-roster-heading" className="grid gap-3">
        <h2 id="student-roster-heading" className="text-xl font-semibold">Student roster</h2>
        {roster.length ? (
          <ul role="list" className="divide-y divide-slate-300 rounded-2xl border border-slate-300 bg-white">
            {roster.map((student) => (
              <li key={student.enrollment_id} className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,3fr)] sm:p-5">
                <h3 className="min-w-0 font-semibold [overflow-wrap:anywhere]">{student.full_name}</h3>
                <dl className="grid grid-cols-2 gap-3 md:grid-cols-4 [&_dt]:text-sm [&_dt]:text-slate-600">
                  <div>
                    <dt>Status</dt>
                    <dd className={student.status === "completed" ? "font-semibold text-green-800" : "font-semibold"}>
                      {progressStatus[student.status]}
                    </dd>
                  </div>
                  <div>
                    <dt>Enrolled version</dt>
                    <dd>{student.version_number}</dd>
                  </div>
                  <div>
                    <dt>Required lessons complete</dt>
                    <dd>{student.confirmed_lessons} of {student.required_lessons}</dd>
                  </div>
                  <div>
                    <dt>Required assessments passed</dt>
                    <dd>{student.passed_assessments} of {student.required_assessments}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        ) : <p className="rounded-2xl border border-slate-300 bg-white p-5">No students are enrolled in this course yet.</p>}
      </section>
    </>
  );
}
