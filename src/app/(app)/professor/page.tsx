import { Suspense } from "react";
import { AccessUnavailable } from "@/src/features/accounts/access/components/access-unavailable";
import { canRenderCoursePage } from "@/src/features/accounts/access/server/course-page-access.server";
import { PageFallback } from "@/src/components/ui/page-fallback";
import { PageHeader } from "@/src/components/ui/page-header";
import { listProfessorCourses } from "@/src/features/courses/authoring/queries/list-professor-courses.server";
import { readCourseAccess } from "@/src/features/accounts/access/queries/read-course-access.server";
import { CreateCourseDialog } from "@/src/features/courses/authoring/components/create-course-dialog";
import { ProfessorCourses } from "@/src/features/courses/authoring/components/professor-courses";

export const metadata = { title: "Professor home" };

export default function Page() {
  return (
    <Suspense fallback={<PageFallback status="Loading professor home" actionWidth="8rem" />}>
      <ProfessorHome />
    </Suspense>
  );
}

async function ProfessorHome() {
  if (!await canRenderCoursePage("professor")) return <AccessUnavailable />;
  const access = await readCourseAccess("professor");
  if (!access) return <AccessUnavailable />;
  const courses = await listProfessorCourses();

  return (
    <>
      <PageHeader title="Professor home" description="Write, review and publish supplementary courses."
        actions={<CreateCourseDialog key={access.userId} professorId={access.userId} />} />
      <p className="sr-only" role="status">Your application is approved.</p>
      <ProfessorCourses courses={courses} />
    </>
  );
}
