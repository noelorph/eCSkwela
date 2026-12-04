import { Suspense } from "react";
import { AccessUnavailable } from "@/src/features/accounts/access/components/access-unavailable";
import { canRenderCoursePage } from "@/src/features/accounts/access/server/course-page-access.server";
import { PageHeaderSkeleton } from "@/src/components/ui/page-fallback";
import { Skeleton } from "@/src/components/ui/skeleton";
import { listStudentCourses } from "@/src/features/courses/catalogue/queries/list-student-courses.server";
import { listStudentSavedCourses } from "@/src/features/learning/enrollment/queries/list-student-saved-courses.server";
import { CatalogueView } from "@/src/features/courses/catalogue/components/catalogue-view";
import { CourseCardList } from "@/src/features/courses/catalogue/components/course-card";

export const metadata = { title: "Courses" };

export default function Page({ searchParams }: PageProps<"/student/courses">) {
  return (
    <Suspense fallback={<CatalogueSkeleton />}>
      <Catalogue searchParams={searchParams} />
    </Suspense>
  );
}

function CatalogueSkeleton() {
  return (
    <>
      <p className="sr-only" role="status">Loading courses</p>
      <div aria-hidden="true"><Skeleton width="7rem" height="1.25rem" /></div>
      <PageHeaderSkeleton />
      <div aria-hidden="true"><Skeleton width="12rem" height="calc(var(--target) + 1px)" /></div>
      <div aria-hidden="true">
        <CourseCardList>
          {[1, 2, 3].map((key) => <li key={key}><Skeleton width="100%" height="12rem" /></li>)}
        </CourseCardList>
      </div>
    </>
  );
}

async function Catalogue({ searchParams }: Pick<PageProps<"/student/courses">, "searchParams">) {
  if (!await canRenderCoursePage("student")) return <AccessUnavailable />;
  const saved = (await searchParams).view === "saved";
  const courses = await (saved ? listStudentSavedCourses() : listStudentCourses());
  return <CatalogueView saved={saved} courses={courses} />;
}
