import { AccessUnavailable } from "@/src/features/accounts/access/access-unavailable";
import { canRenderCoursePage } from "@/src/features/accounts/access/course-page-access";
import { PageTitle } from "@/src/components/ui/page-title";
import { listProfessorCourses } from "@/src/features/courses/authoring/authoring";
import { readCourseAccess } from "@/src/features/accounts/access/course-access";
import { CreateCourseDialog } from "@/src/features/courses/authoring/create-course-dialog";
import { ProfessorCourses } from "@/src/features/courses/authoring/professor-courses";

export const metadata = { title: "Professor home" };

export default async function Page() {
  if (!await canRenderCoursePage("professor")) return <AccessUnavailable />;
  const access = await readCourseAccess("professor");
  if (!access) return <AccessUnavailable />;
  const courses = await listProfessorCourses();

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageTitle>Professor home</PageTitle>
        <CreateCourseDialog key={access.userId} professorId={access.userId} />
      </div>
      <p className="sr-only" role="status">Your application is approved.</p>
      <ProfessorCourses courses={courses} />
    </>
  );
}
