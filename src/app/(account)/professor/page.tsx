import { createCourseDraft } from "@/src/app/actions/course-authoring";
import { CourseActionForm } from "@/src/components/courses/course-action-form";
import { requireCoursePageRole } from "@/src/components/courses/course-page-access";
import { PageTitle } from "@/src/components/ui/page-title";
import { listProfessorCourses } from "@/src/lib/courses/authoring";
import { ProfessorCourses } from "./professor-courses";

export const metadata = { title: "Professor home" };

export default async function Page() {
  await requireCoursePageRole("professor");
  const courses = await listProfessorCourses();

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageTitle>Professor home</PageTitle>
        <CourseActionForm action={createCourseDraft} fields={{ title: "" }}
          label="Create course" pendingLabel="Opening editor…" />
      </div>
      <p className="sr-only" role="status">Your application is approved.</p>
      <ProfessorCourses courses={courses} />
    </>
  );
}
