import { Suspense } from "react";
import { AccessUnavailable } from "@/src/features/accounts/access/components/access-unavailable";
import { canRenderCoursePage } from "@/src/features/accounts/access/server/course-page-access.server";
import { PageFallback } from "@/src/components/ui/page-fallback";
import { PageHeader } from "@/src/components/ui/page-header";
import { listProfessorCourses } from "@/src/features/courses/authoring/queries/list-professor-courses.server";
import { readCourseDraftChoices } from "@/src/features/courses/authoring/queries/get-course-draft.server";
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
  const [choices, courses] = await Promise.all([readCourseDraftChoices(), listProfessorCourses()]);
  if (!choices) return <AccessUnavailable />;

  return (
    <>
      <PageHeader title="Professor home" description="Write, review and publish supplementary courses."
        actions={<CreateCourseDialog key={choices.professorId} professorId={choices.professorId} choices={choices} />} />
      <p className="sr-only" role="status">Your application is approved.</p>
      <ProfessorCourses courses={courses} />
    </>
  );
}
