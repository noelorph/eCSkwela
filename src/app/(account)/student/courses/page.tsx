import Link from "next/link";
import { setCourseBookmark } from "@/src/app/actions/course-learning";
import { CourseActionForm } from "@/src/components/courses/course-action-form";
import { AccessUnavailable } from "@/src/components/account/access-unavailable";
import { canRenderCoursePage } from "@/src/components/courses/course-page-access";
import { PageTitle } from "@/src/components/ui/page-title";
import { listStudentCourses, listStudentSavedCourses } from "@/src/lib/learning/student";

export const metadata = { title: "Courses" };

export default async function Page({ searchParams }: PageProps<"/student/courses">) {
  if (!await canRenderCoursePage("student")) return <AccessUnavailable />;
  const saved = (await searchParams).view === "saved";
  const courses = await (saved ? listStudentSavedCourses() : listStudentCourses());

  return (
    <>
      <Link href="/student" className="phase-one-link justify-self-start">Student home</Link>
      <PageTitle key={saved ? courses.length : "catalogue"}>{saved ? "Saved courses" : "Browse courses"}</PageTitle>
      <nav aria-label="Course catalogue" className="flex flex-wrap gap-x-4 border-b border-slate-300">
        <Link href="/student/courses" aria-current={saved ? undefined : "page"}
          className="phase-one-link border-b-2 border-transparent aria-[current=page]:border-blue-700">All courses</Link>
        <Link href="/student/courses?view=saved" aria-current={saved ? "page" : undefined}
          className="phase-one-link border-b-2 border-transparent aria-[current=page]:border-blue-700">Saved</Link>
      </nav>
      {saved && <p role="status" className="sr-only">{courses.length} {courses.length === 1 ? "saved course" : "saved courses"}</p>}
      {courses.length ? (
        <div className="@container">
          <ul className="grid gap-4 @xl:grid-cols-2">
            {courses.map((course) => (
              <li key={course.id} className="grid min-w-0 content-start gap-3 rounded-2xl border border-slate-300 bg-white p-5 [overflow-wrap:anywhere]">
                {"unavailable" in course ? (
                  <>
                    <h2 className="text-xl font-semibold">Unavailable course</h2>
                    <CourseActionForm action={setCourseBookmark} fields={{ course_id: course.id, saved: "false" }}
                      label="Remove unavailable bookmark" pendingLabel="Removing bookmark…" variant="secondary" />
                  </>
                ) : (
                  <>
                    <div>
                      <h2 className="text-xl font-semibold">
                        <Link href={`/student/courses/${course.id}`} className="phase-one-link !text-lg">{course.title}</Link>
                      </h2>
                      {course.enrolled && <p className="text-sm font-semibold text-green-800">Enrolled</p>}
                    </div>
                    {course.summary && <p>{course.summary}</p>}
                    <CourseActionForm action={setCourseBookmark}
                      fields={{ course_id: course.id, saved: String(!course.saved) }}
                      label={course.saved ? "Remove from saved courses" : "Save course"}
                      labelContext={course.title ?? undefined}
                      pendingLabel={course.saved ? "Removing bookmark…" : "Saving course…"} variant="secondary" />
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-300 bg-white p-5">
          <p>{saved ? "You have no saved courses." : "There are no published courses available yet."}</p>
        </div>
      )}
    </>
  );
}
