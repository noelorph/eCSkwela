import { AccessUnavailable } from "@/src/components/account/access-unavailable";
import { canRenderCoursePage } from "@/src/components/courses/course-page-access";
import { PageTitle } from "@/src/components/ui/page-title";
import { listProfessorCourses } from "@/src/lib/courses/authoring";
import { readCourseAccess } from "@/src/lib/courses/data-access";
import { CreateCourseDialog } from "./create-course-dialog";
import { ProfessorCourses } from "./professor-courses";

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
