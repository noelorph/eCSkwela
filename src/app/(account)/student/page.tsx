import Link from "next/link";
import { requireCoursePageRole } from "@/src/components/courses/course-page-access";
import { PageTitle } from "@/src/components/ui/page-title";
import { listStudentBadges, listStudentEnrollments } from "@/src/lib/learning/student";
import { CourseBadge } from "./course-badge";
import { CourseProgressStatus } from "./course-progress-status";

export const metadata = { title: "Student home" };

export default async function Page() {
  await requireCoursePageRole("student");
  const [enrolled, badges] = await Promise.all([listStudentEnrollments(), listStudentBadges()]);

  return (
    <>
      <PageTitle>Student home</PageTitle>
      <p className="sr-only" role="status">Your application is approved.</p>
      <section aria-labelledby="continue-learning-heading" className="grid gap-4 rounded-2xl border border-slate-300 bg-white p-5">
        <h2 id="continue-learning-heading" className="text-xl font-semibold">
          {enrolled.length ? "Continue learning" : "Find a course"}
        </h2>
        {enrolled.length ? (
          <ul className="divide-y divide-slate-200">
            {enrolled.map((course) => {
              const path = `/student/courses/${course.id}`;
              const isPaused = course.availability === "unpublished";
              return (
                <li key={course.id} className="flex flex-wrap items-center justify-between gap-x-4 py-3">
                  <div className="min-w-0">
                    <h3 id={`course-${course.id}`} className="font-semibold [overflow-wrap:anywhere]">{course.title}</h3>
                    {(!isPaused || course.completed) && (
                      <CourseProgressStatus completed={course.completed} started={course.started} />
                    )}
                    {isPaused && <p className="text-sm text-slate-600">Study paused</p>}
                  </div>
                  <div className="flex flex-wrap gap-x-4">
                    {isPaused ? (
                      <Link href={path} className="phase-one-link" aria-describedby={`course-${course.id}`}>Course details</Link>
                    ) : (
                      <Link href={`${path}/learn?lesson=resume`} className="phase-one-link" aria-describedby={`course-${course.id}`}>
                        {course.completed ? "Review lessons" : "Continue learning"}
                      </Link>
                    )}
                    <Link href={`${path}/progress`} className="phase-one-link" aria-describedby={`course-${course.id}`}>Course progress</Link>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : <p>Choose a supplementary course to start learning.</p>}
        <Link href="/student/courses" className="justify-self-start"
          data-phase-one-action={enrolled.length ? "secondary" : "primary"}>Browse courses</Link>
      </section>
      <div className="grid gap-4 sm:grid-cols-2">
        <section aria-labelledby="diagnostic-heading" className="grid content-start gap-2 rounded-2xl border border-slate-300 bg-white p-5">
          <h2 id="diagnostic-heading">
            <Link href="/student/diagnostic" className="phase-one-link !text-xl">Diagnostic</Link>
          </h2>
          <p>Check your computer science foundations and revisit past results.</p>
        </section>
        <section aria-labelledby="saved-heading" className="grid content-start gap-2 rounded-2xl border border-slate-300 bg-white p-5">
          <h2 id="saved-heading">
            <Link href="/student/courses?view=saved" className="phase-one-link !text-xl">Saved courses</Link>
          </h2>
          <p>Find the courses you bookmarked.</p>
        </section>
      </div>
      <section aria-labelledby="badges-heading" className="grid gap-3">
        <h2 id="badges-heading" className="text-xl font-semibold">Earned badges</h2>
        {badges.length ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {badges.map((badge) => <CourseBadge key={badge.completion_id} badge={badge} />)}
          </div>
        ) : <p>Verified course completions will appear here.</p>}
      </section>
    </>
  );
}
