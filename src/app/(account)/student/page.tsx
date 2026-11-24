import Link from "next/link";
import { AccessUnavailable } from "@/src/components/account/access-unavailable";
import { canRenderCoursePage } from "@/src/components/courses/course-page-access";
import { PageTitle } from "@/src/components/ui/page-title";
import { listStudentBadges, listStudentEnrollments } from "@/src/lib/learning/student";
import { CourseBadge } from "./course-badge";
import { CourseProgressStatus } from "./course-progress-status";

export const metadata = { title: "Student home" };

export default async function Page() {
  if (!await canRenderCoursePage("student")) return <AccessUnavailable />;
  const [enrolled, badges] = await Promise.all([listStudentEnrollments(), listStudentBadges()]);
  const card = "min-w-0 rounded-xl border border-slate-300 bg-white p-4";

  return (
    <div className="grid gap-3">
      <div className={`${card} flex flex-wrap items-center justify-between gap-3`}>
        <div className="grid min-w-0 gap-1 [&_h1]:leading-tight">
          <PageTitle>Student home</PageTitle>
          <p className="text-sm text-slate-600">Pick up where you left off or discover a supplementary course.</p>
        </div>
        <Link href="/student/courses" data-phase-one-action={enrolled.length ? "secondary" : "primary"}>
          Browse courses
        </Link>
      </div>
      <p className="sr-only" role="status">Your application is approved.</p>
      <div className="grid items-start gap-3 md:grid-cols-2">
        <section aria-labelledby="continue-learning-heading" className={`${card} grid gap-2`}>
          <h2 id="continue-learning-heading" className="text-lg font-semibold">
            {enrolled.length ? "Continue learning" : "Find a course"}
          </h2>
          {enrolled.length ? (
            <ul className="divide-y divide-slate-200">
              {enrolled.map((course) => {
                const path = `/student/courses/${course.id}`;
                const isPaused = course.availability === "unpublished";
                return (
                  <li key={course.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <h3 id={`course-${course.id}`} className="font-semibold [overflow-wrap:anywhere]">{course.title}</h3>
                      {(!isPaused || course.completed) && (
                        <CourseProgressStatus completed={course.completed} started={course.started} />
                      )}
                      {isPaused && <p className="text-sm text-slate-600">Study paused</p>}
                    </div>
                    <div className="flex flex-wrap gap-x-3">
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
          ) : <p className="text-sm text-slate-600">Choose a supplementary course to start learning.</p>}
        </section>
        <section aria-labelledby="diagnostic-heading" className={card}>
          <h2 id="diagnostic-heading">
            <Link href="/student/diagnostic" className="phase-one-link !text-lg">Diagnostic</Link>
          </h2>
          <p className="text-sm text-slate-600">Check your computer science foundations and revisit past results.</p>
        </section>
        <section aria-labelledby="saved-heading" className={card}>
          <h2 id="saved-heading">
            <Link href="/student/courses?view=saved" className="phase-one-link !text-lg">Saved courses</Link>
          </h2>
          <p className="text-sm text-slate-600">Find the courses you bookmarked.</p>
        </section>
        <section aria-labelledby="badges-heading" className={`${card} grid gap-2`}>
          <h2 id="badges-heading" className="text-lg font-semibold">Earned badges</h2>
          {badges.length ? (
            <div className="grid gap-3 xl:grid-cols-2">
              {badges.map((badge) => <CourseBadge key={badge.completion_id} badge={badge} />)}
            </div>
          ) : <p className="text-sm text-slate-600">Verified course completions will appear here.</p>}
        </section>
      </div>
    </div>
  );
}
